package io.ladylex.assistant;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.hardware.HardwareBuffer;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.*;
import android.view.accessibility.*;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

/** Bound only in the separate opt-in APK. All sessions require a new in-app confirmation. */
public final class GameService extends AccessibilityService implements Main.Link {
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final ExecutorService observer=Executors.newSingleThreadExecutor();
    private volatile Session current;
    private LinearLayout panel;
    private TextView status;
    private WindowManager wm;
    private static long now(){return SystemClock.elapsedRealtime();}

    @Override protected void onServiceConnected(){
        super.onServiceConnected();
        wm=getSystemService(WindowManager.class);
        Main.service=this;
    }
    private volatile boolean testing;
    @Override public boolean busy(){return current!=null||testing;}
    @Override public void test(Main caller){
        if(busy()||Main.service!=this||!caller.hasWindowFocus())return;
        testing=true;
        new ScreenTest(caller,this,worker,()->testing=false).run();
    }
    @Override public void start(String type,JSONObject plan,Intent permission)throws Exception{
        if(busy()||Main.service!=this||!("run".equals(type)||"scan".equals(type)||"tour".equals(type)||"supplies".equals(type)||"shelf".equals(type)||"portCheck".equals(type)||"daily".equals(type)||"waitVoyage".equals(type)||"fleetRead".equals(type)||"passage".equals(type)||"advance".equals(type)||"resumeSea".equals(type)||"regroup".equals(type)||"seaRest".equals(type)))throw new IllegalStateException();
        if(!Main.verified(getPackageManager(),Main.GAME,Main.GAME_CERT))throw new IllegalStateException();
        if(!"resumeSea".equals(type)&&!"scan".equals(type)&&getSharedPreferences("sea-in-progress",0).contains("state"))
            throw new IllegalStateException("请先核对上次未结束的战斗");
        final boolean tasks="run".equals(type);
        final DailyRules daily="daily".equals(type)?new DailyRules(plan):null;
        final int waitMinutes="waitVoyage".equals(type)?DailyRules.waitMinutes(plan):0;
        if("resumeSea".equals(type)&&plan.length()!=0)throw new IllegalArgumentException();
        final Regroup changes="regroup".equals(type)?new Regroup(plan):null;
        final Passage passage=changes!=null?changes.target:"resumeSea".equals(type)?Passage.pending(getSharedPreferences("sea-in-progress",0)):
            ("passage".equals(type)||"advance".equals(type))?new Passage(plan,"advance".equals(type)):null;
        if(!tasks&&waitMinutes==0&&daily==null&&passage==null&&plan.length()!=0)throw new IllegalArgumentException();
        final Session s=new Session(type,tasks?Jobs.compile(this,plan):Collections.emptyList(),plan.optInt("fastBudget",0),plan.optJSONObject("rotation"),waitMinutes>0?waitMinutes+4:Jobs.sessionMinutes(plan));
        s.voyageMinutes=waitMinutes;s.passage=passage;s.changes=changes;s.operation=type;
        if(tasks)s.collection.addAll(CollectionsStep.kinds(plan));
        if(daily!=null)s.daily=new Daily(GameService.this,daily);
        if(permission!=null){
            if(!s.portCheck)throw new IllegalArgumentException();
            s.share=ScreenShare.begin(this,permission,()->s.stop("系统已结束临时共享"));
        }
        current=s;
        try{worker.execute(s);}
        catch(RejectedExecutionException failure){
            current=null;s.stop("服务尚未就绪，本轮未开始");throw failure;
        }
    }
    @Override public void cancel(String why){
        Session s=current;
        if(s!=null)s.stop(why);
    }
    @Override public void onInterrupt(){cancel("系统中断了联动");}
    @Override public void onDestroy(){
        if(Main.service==this)Main.service=null;
        cancel("服务已关闭");removePanel();
        observer.shutdown();worker.shutdownNow();super.onDestroy();
    }
    @Override public void onAccessibilityEvent(AccessibilityEvent event){
        // Never inspect text, names of other apps or the contents of any accessibility subtree.
        final Session s=current;
        if(s!=null&&s.started)s.lastCheck=0;
    }
    private int gameWindow(boolean fullScreen){
        AccessibilityNodeInfo root=null;
        List<AccessibilityWindowInfo> windows=null;
        try{
            if(!getSystemService(PowerManager.class).isInteractive()||
               getSystemService(KeyguardManager.class).isKeyguardLocked())return -1;
            root=getRootInActiveWindow();
            if(root==null||!Main.GAME.contentEquals(String.valueOf(root.getPackageName())))return -1;
            int id=root.getWindowId();
            windows=getWindows();
            boolean focused=false;
            for(AccessibilityWindowInfo w:windows){
                if(w.getType()==AccessibilityWindowInfo.TYPE_INPUT_METHOD)return -1;
                if(w.getType()!=AccessibilityWindowInfo.TYPE_APPLICATION)continue;
                if(w.getId()!=id)return -1;
                if(!w.isActive()||!w.isFocused())return -1;
                if(Build.VERSION.SDK_INT>=33&&w.getDisplayId()!=Display.DEFAULT_DISPLAY)return -1;
                Rect rect=new Rect();w.getBoundsInScreen(rect);
                Point display=new Point();wm.getDefaultDisplay().getRealSize(display);
                if(fullScreen&&(Math.abs(rect.left)>1||Math.abs(rect.top)>1||
                    Math.abs(rect.width()-display.x)>1||Math.abs(rect.height()-display.y)>1))return -1;
                focused=true;
            }
            return focused?id:-1;
        }catch(RuntimeException e){return -1;}
        finally{
            if(root!=null)root.recycle();
            if(windows!=null)for(AccessibilityWindowInfo w:windows)w.recycle();
        }
    }
    private int dp(int n){return Math.round(getResources().getDisplayMetrics().density*n);}
    private TextView control(String name,int bg,View.OnClickListener listener){
        TextView v=new TextView(this);
        v.setText(name);v.setTextSize(12);v.setTextColor(Color.WHITE);v.setGravity(Gravity.CENTER);
        v.setPadding(dp(9),dp(7),dp(9),dp(7));v.setMinHeight(dp(36));
        GradientDrawable d=new GradientDrawable();d.setColor(bg);d.setCornerRadius(dp(9));v.setBackground(d);
        if(listener!=null)v.setOnClickListener(listener);
        panel.addView(v);return v;
    }
    private void removePanel(){
        if(panel!=null)try{wm.removeViewImmediate(panel);}catch(RuntimeException ignored){}
        panel=null;status=null;
    }
    private void showPanel(Session s){
        if(current!=s||!s.running)return;
        try{
            removePanel();
            panel=new LinearLayout(this);
            panel.setOrientation(LinearLayout.VERTICAL);
            WindowManager.LayoutParams lp=new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL|
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,PixelFormat.TRANSLUCENT);
            lp.gravity=Gravity.LEFT|Gravity.CENTER_VERTICAL;
            lp.x=dp(4);
            status=control(s.read?"已读 0 页":"准备中",0xf01a3559,null);
            if(s.read){
                control("读本页",0xf01267bb,v->{s.manual.set(true);v.announceForAccessibility("已请求读取本页");});
                control("连续读",0xf01d746d,v->{
                    s.follow=!s.follow;
                    ((TextView)v).setText(s.follow?"暂停读":"连续读");
                });
                control("完成",0xf0174580,v->{s.reopen=true;s.stop("盘点结束");});
            }
            control("停止",0xf0b33636,v->s.stop("你已停止本轮"));
            panel.addOnLayoutChangeListener((v,left,top,right,bottom,ol,ot,or,ob)->{
                int[] xy=new int[2];v.getLocationOnScreen(xy);
                s.bounds=new Rect(xy[0],xy[1],xy[0]+v.getWidth(),xy[1]+v.getHeight());
            });
            wm.addView(panel,lp);
            s.progress=now();
            s.panelReady=true;
            ui.post(new Runnable(){
                @Override public void run(){
                    if(current!=s||!s.running)return;
                    if(now()>=s.expires){s.stop("本轮已到安全时限");return;}
                    if(RunSafety.stalled(now(),s.progress,55000)){
                        s.stop("识别长时间无进展，本轮已停止");return;
                    }
                    // Avoid periodic accessibility binder queries on the main looper.
                    if(s.checkPending.compareAndSet(false,true)){
                        try{observer.execute(()->{
                            try{
                                if(current==s&&s.running&&s.window()<0)s.stop("已离开游戏或锁屏，已停止");
                            }finally{s.checkPending.set(false);}
                        });}catch(RejectedExecutionException e){s.stop("服务已关闭");return;}
                    }
                    ui.postDelayed(this,400);
                }
            });
        }catch(RuntimeException e){s.stop("无法显示停止按钮，已取消");}
    }

    private final class Session implements Runnable,Vision.Device {
        final boolean read,tour,supplies,shelf,portCheck,fleetRead;
        final int budget;
        final long startAt,untilTime;
        final List<Jobs.Job> jobs;
        final List<String> collection=new ArrayList<>();
        int attempts;
        ScreenShare.Session share;
        Daily daily;
        Passage passage;
        Regroup changes;
        String operation;
        int voyageMinutes;
        final AtomicBoolean manual=new AtomicBoolean(),checkPending=new AtomicBoolean();
        volatile long progress=now();
        final long expires;
        final int sessionMinutes;
        volatile boolean running=true,started,panelReady,follow,reopen;
        volatile long lastCheck;
        volatile int currentWindow=-1;
        volatile String reason="";
        long lastFrame;
        int screenW,screenH;
        Session(String type,List<Jobs.Job> jobs,int budget,JSONObject rotation,int minutes){
            sessionMinutes=minutes;
            expires=now()+minutes*60000L;
            fleetRead="fleetRead".equals(type);
            portCheck="passage".equals(type)||"advance".equals(type)||"resumeSea".equals(type)||"regroup".equals(type)||"seaRest".equals(type)||"waitVoyage".equals(type)||"portCheck".equals(type)||"daily".equals(type)||fleetRead;
            read="scan".equals(type);supplies=portCheck||"supplies".equals(type);tour=supplies||"tour".equals(type);
            shelf="shelf".equals(type);
            this.jobs=jobs;this.budget=budget;
            startAt=rotation==null?0:rotation.optLong("startAt");
            untilTime=rotation==null?Long.MAX_VALUE:rotation.optLong("until");
            long currentTime=System.currentTimeMillis();
            if(rotation!=null&&(startAt>currentTime+(minutes-30)*60000L||startAt>=untilTime||untilTime<=currentTime||untilTime>currentTime+86400000L))
                throw new IllegalArgumentException("休整或活动时限已失效");
        }
        int window(){
            if(!running||current!=this||now()>=expires)return -1;
            int id=gameWindow(!read||Build.VERSION.SDK_INT<34);
            if(id<0||started&&currentWindow!=id)return -1;
            lastCheck=now();return id;
        }
        @Override public boolean live(){
            return running&&panelReady&&current==this&&now()<expires&&(now()-lastCheck<180||window()>=0);
        }
        synchronized void stop(String text){
            if(!running)return;
            running=false;reason=text;
            if(portCheck&&text!=null&&text.length()<=68&&text.matches("[，、。 0-9a-zA-Z（）一-龥·\\-]+"))
                android.util.Log.i("LadyLexStatus","stage 已停止 "+text);
            ui.post(()->{if(share!=null)share.finish();if(current==this)removePanel();});
        }
        private volatile Rect bounds;
        @Override public void liftPanel(boolean aboveLabels){
            positionPanel(false,aboveLabels);
        }
        @Override public void clearChapterLabels(boolean reading){
            positionPanel(reading,false);
        }
        private void positionPanel(boolean voyage,boolean aboveLabels){
            ui.post(()->{
                if(current!=this||!running||panel==null)return;
                try{
                    WindowManager.LayoutParams lp=(WindowManager.LayoutParams)panel.getLayoutParams();
                    lp.x=voyage?Voyages.panelX(screenW):dp(4);
                    lp.y=aboveLabels?-Math.round(screenH*.17f):0;
                    wm.updateViewLayout(panel,lp);
                    // Translating a window need not change the size of its root view.
                    // Publish the new stop area even if no layout listener fired.
                    panel.postOnAnimation(()->{
                        if(current!=this||!running||panel==null)return;
                        int[] xy=new int[2];panel.getLocationOnScreen(xy);
                        bounds=new Rect(xy[0],xy[1],xy[0]+panel.getWidth(),xy[1]+panel.getHeight());
                    });
                }catch(RuntimeException ex){stop("无法移动停止按钮，已中断");}
            });
        }
        private volatile String caption="准备中";
        @Override public boolean ownLabel(String text,JSONArray box,int w,int h){
            // MediaProjection includes our stop control. Exclude its own words
            // only within this session's actual Android view, never the game area.
            Rect r=bounds;
            if(share==null||r==null||box.length()!=4||w!=screenW||h!=screenH||
                    !(text.equals("停止")||text.equals(caption)))return false;
            int x=box.optInt(0),y=box.optInt(1);
            return r.contains(x+box.optInt(2)/2,y+box.optInt(3)/2)&&x>=r.left-4&&
                x+box.optInt(2)<=r.right+6&&y>=r.top-4&&y+box.optInt(3)<=r.bottom+6;
        }
        @Override public void stage(String name){
            progress=now();
            if(portCheck)android.util.Log.i("LadyLexStatus","stage "+name);
            final String value=name.length()>7?name.substring(0,7):name;
            ui.post(()->{if(status!=null&&current==this&&running){caption=value.replace(" ","");status.setText(value);}});
        }
        @Override public Bitmap frame()throws Exception{
            long pause=lastFrame+420-now();
            if(pause>0)SystemClock.sleep(pause);
            int win=window();
            if(!panelReady||win<0)throw new IllegalStateException("离开游戏");
            lastFrame=progress=now();
            if(share!=null){
                Point size=new Point();wm.getDefaultDisplay().getRealSize(size);
                Bitmap b=share.take(size,()->window()==win);
                if(window()!=win){b.recycle();throw new IllegalStateException("页面已切换");}
                screenW=b.getWidth();screenH=b.getHeight();
                return b;
            }
            CompletableFuture<Bitmap> future=new CompletableFuture<>();
            TakeScreenshotCallback callback=new TakeScreenshotCallback(){
                @Override public void onFailure(int code){future.completeExceptionally(new IllegalStateException("无法读屏"));}
                @Override public void onSuccess(ScreenshotResult result){
                    Bitmap wrapper=null;
                    try(HardwareBuffer buf=result.getHardwareBuffer()){
                        if(!running||future.isCancelled()||window()!=win)throw new IllegalStateException();
                        if((buf.getUsage()&HardwareBuffer.USAGE_PROTECTED_CONTENT)!=0)
                            throw new IllegalStateException("受保护画面已停止");
                        wrapper=Bitmap.wrapHardwareBuffer(buf,result.getColorSpace());
                        if(wrapper==null)throw new IllegalStateException();
                        Bitmap b=wrapper.copy(Bitmap.Config.ARGB_8888,false);
                        if(!future.complete(b))b.recycle();
                    }catch(Throwable t){future.completeExceptionally(t);}
                    finally{if(wrapper!=null)wrapper.recycle();}
                }
            };
            Executor capture=command->{
                try{observer.execute(command);}
                catch(RejectedExecutionException stopped){command.run();} // close a late buffer after shutdown
            };
            if(Build.VERSION.SDK_INT>=34)takeScreenshotOfWindow(win,capture,callback);
            else takeScreenshot(Display.DEFAULT_DISPLAY,capture,callback);
            try{
                Bitmap b=future.get(5,TimeUnit.SECONDS);
                if(window()!=win){b.recycle();throw new IllegalStateException("页面已切换");}
                screenW=b.getWidth();screenH=b.getHeight();
                return b;
            }finally{future.cancel(false);}
        }
        @Override public boolean move(int x,int y,int a,int b,int ms){
            if(read||!started||!live()||window()<0||now()-lastFrame>6000||++attempts>2400)return false;
            final CompletableFuture<Boolean> done=new CompletableFuture<>();
            try{
                // The layout listener publishes an immutable snapshot. Binder lookups,
                // high-resolution frame copies and gesture submission stay off the UI thread.
                Rect area=bounds;
                Point size=new Point();wm.getDefaultDisplay().getRealSize(size);
                if(screenW!=size.x||screenH!=size.y||area==null||area.contains(x,y)||area.contains(a,b))return false;
                Path path=new Path();path.moveTo(x,y);
                if(x!=a||y!=b)path.lineTo(a,b);
                GestureDescription gesture=new GestureDescription.Builder()
                    .addStroke(new GestureDescription.StrokeDescription(path,0,ms<=0?60:Math.max(50,ms))).build();
                // Updating the status text can change the width of the stop panel
                // during the window query. Settle it before dispatch, never replay a gesture.
                if(window()<0||!running||current!=this||!panelReady)return false;
                if(!area.equals(bounds)){
                    area=bounds;
                    if(area==null||area.contains(x,y)||area.contains(a,b)||!RunSafety.waitFor(this::live,85))return false;
                    wm.getDefaultDisplay().getRealSize(size);
                    if(size.x!=screenW||size.y!=screenH||window()<0)return false;
                }
                if(!running||current!=this||!panelReady||!area.equals(bounds)||now()-lastFrame>6000)return false;
                if(!dispatchGesture(gesture,new GestureResultCallback(){
                    @Override public void onCompleted(GestureDescription g){done.complete(true);}
                    @Override public void onCancelled(GestureDescription g){done.complete(false);}
                },ui))return false;
                return done.get(ms+2000L,TimeUnit.MILLISECONDS)&&live();
            }catch(InterruptedException e){Thread.currentThread().interrupt();return false;}
            catch(Exception e){return false;}
            finally{done.cancel(false);}
        }
        void collect(Vision v,JSONArray pages)throws Exception{
            Set<List<String>> seen=new HashSet<>();
            long next=0;
            while(live()){
                if(pages.length()>=32){stop("已收集 32 页，请先核对");break;}
                if(!manual.getAndSet(false)&&(!follow||now()<next)){progress=now();SystemClock.sleep(90);continue;}
                stage("识别中");
                Bitmap b=frame();
                JSONObject page;
                try{page=v.scan(b);}finally{b.recycle();}
                if(!live())break;
                List<String> key=new ArrayList<>();
                JSONArray lines=page.getJSONArray("lines");
                for(int i=0;i<lines.length();i++){
                    String t=lines.getJSONObject(i).getString("text");
                    if(!t.matches("(读本页|停止|完成|连续读|暂停读|已读\\d+页|识别中)"))key.add(t);
                }
                Collections.sort(key);
                if(!key.isEmpty()&&seen.add(key))pages.put(page);
                stage(key.isEmpty()?"请重试":"已读"+pages.length()+"页");
                next=now()+1700;
            }
        }
        @Override public void run(){
            JSONArray pages=new JSONArray();
            try{
                long until=now()+25000,stableAt=0;
                int candidate=-1;
                while(running&&now()<until){
                    int found=window();
                    if(found<0||found!=candidate){candidate=found;stableAt=now();}
                    if(found>=0&&now()-stableAt>=1600){currentWindow=found;started=true;break;}
                    SystemClock.sleep(250);
                }
                if(!started){stop("未检测到全屏游戏，请先手动登录国服官网版");return;}
                ui.post(()->showPanel(this));
                until=now()+3500;
                while(running&&!panelReady&&now()<until)SystemClock.sleep(50);
                if(!live()){stop("游戏窗口或停止按钮未就绪");return;}
                try(Vision v=new Vision(GameService.this,this,budget)){
                    if(read)collect(v,pages);
                    else if(shelf){
                        String note=Trophies.inspect(v,this,pages);
                        if(live()){reopen=true;stop(note);}
                    }
                    else if(tour){
                        Inspection inspector=new Inspection(GameService.this);
                        if("seaRest".equals(operation)){
                            if(getSharedPreferences("sea-in-progress",0).contains("state"))throw new IllegalStateException("请先结束当前战斗");
                            inspector.awaitHome(v,this);
                            String result=new Bath(GameService.this,v,this).rest();
                            if(live()){reopen=true;stop(result);}
                            return;
                        }
                        if(passage!=null){
                            String status=changes!=null?changes.run(GameService.this,v,this,inspector,pages):
                                passage.run(GameService.this,v,this,inspector,pages,operation);
                            if(live()){reopen=true;stop(status);}
                            return;
                        }
                        if(daily!=null&&daily.finishing()){
                            daily.finishExercise(v,this,inspector,pages);
                            if(live()){reopen=true;stop("已回到母港");}
                            return;
                        }
                        if(portCheck)inspector.awaitHome(v,this,voyageMinutes>0||daily!=null&&daily.voyageSelected()?new Voyages(GameService.this):null,
                            daily!=null&&daily.claimSelected(),"portCheck".equals(operation)||"daily".equals(operation));
                        if(voyageMinutes>0){
                            inspector.bind(v,this);
                            Voyages.Result r=new Voyages(GameService.this).run(inspector,this,voyageMinutes);
                            if(live()){reopen=true;stop(r.message());}
                            return;
                        }
                        if(fleetRead){
                            inspector.enterLineup(v,this);
                            new FleetRead(v,this).run(pages);
                            inspector.atHome();
                        }
                        else if(daily!=null)daily.run(v,this,inspector,pages);
                        else{
                            inspector.run(v,this,pages);
                            if(supplies){
                                inspector.yard(pages);
                                new Bath(GameService.this,v,this).inspectStock(pages);
                            }
                        }
                        if(live()){reopen=true;stop("已回到母港");}
                    }
                    else{
                        while(live()&&System.currentTimeMillis()<startAt){
                            stage("等待休整");SystemClock.sleep(600);
                        }
                        String skipped="";
                        for(Jobs.Job j:jobs){
                            if(!live()||!v.port()){stop("未确认母港，请登录并关闭弹窗后重新开始");return;}
                            if(System.currentTimeMillis()>=untilTime){stop("已到活动截止时间，不再出征");return;}
                            if(j.kind.equals("build")){
                                int stock=new Inspection(GameService.this).blueprints(v,this);
                                if(!j.allowsBuild(stock)){
                                    skipped="蓝图 "+stock+" 张，需保留 "+j.buildReserve+" 张，跳过建造。";
                                    stage(skipped);
                                    continue;
                                }
                            }
                            if(j.kind.equals("repair"))new Bath(GameService.this,v,this).run();
                            else v.execute(j);
                        }
                        if(!collection.isEmpty())
                            new CollectionsStep(GameService.this).run(collection,v,this,key->ui.post(()->Main.receipt(key)));
                        stop(skipped+"流程已结束，请按游戏结果核对");
                    }
                }
                stop(now()>=expires?"本轮已达 "+sessionMinutes+" 分钟上限":"游戏不在前台，已停止");
            }catch(IllegalArgumentException|IllegalStateException e){
                String msg=e.getMessage();
                stop(msg!=null&&msg.length()<70&&msg.matches(".*[\\u4e00-\\u9fff].*")?msg:"本轮已停止，请检查游戏画面");
            }catch(Throwable t){stop("本轮已停止，请核对画面、系统版本和可用内存");}
            finally{
                if(running)stop("已停止");
                final String script=Main.encodePages(pages);
                ui.post(()->{
                    if(share!=null)share.finish();
                    if(current!=this)return;
                    current=null;removePanel();
                    String result=passage!=null?reason:daily!=null?daily.report(reason):RunSafety.result(reason,read||tour||shelf?pages.length():0);
                    if(daily!=null)daily.deliverReceipts();
                    Main.deliver(script,result);
                    Toast.makeText(GameService.this,result,Toast.LENGTH_SHORT).show();
                    if(reopen){
                        try{startActivity(new Intent(GameService.this,Main.class)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP));}
                        catch(RuntimeException ignored){}
                    }
                });
            }
        }
    }
}
