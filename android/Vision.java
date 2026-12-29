package io.ladylex.assistant;

import android.content.Context;
import android.graphics.Bitmap;
import android.os.SystemClock;
import com.sun.jna.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/** 64-bit MaaFramework v5.16.1. OCR and task inputs are kept in process memory. */
public final class Vision implements AutoCloseable {
    public interface Device {
        boolean live();
        Bitmap frame() throws Exception;
        boolean move(int x,int y,int x2,int y2,int ms);
        void stage(String name);
        default void liftPanel(boolean aboveLabels){}
        default void clearChapterLabels(boolean reading){}
        default boolean ownLabel(String text,JSONArray box,int w,int h){return false;}
    }
    public interface BoolFn extends Callback { byte invoke(Pointer p); }
    public interface Fill extends Callback { byte invoke(Pointer p,Pointer dst); }
    public interface Features extends Callback { long invoke(Pointer p); }
    public interface Tap extends Callback { byte invoke(int x,int y,Pointer p); }
    public interface Swipe extends Callback { byte invoke(int x,int y,int X,int Y,int d,Pointer p); }
    public interface Touch extends Callback { byte invoke(int a,int b,int c,int d,Pointer p); }
    public interface Key extends Callback { byte invoke(int key,Pointer p); }
    public interface Shell extends Callback { byte invoke(Pointer a,long b,Pointer c,Pointer d); }
    public interface Event extends Callback { void invoke(Pointer ctx,String type,String json,Pointer p); }
    public interface Reset extends Callback {
        byte invoke(Pointer ctx,long id,String name,String action,String param,long reco,Pointer box,Pointer data);
    }
    public interface Api extends Library {
        String MaaVersion();
        byte MaaGlobalSetOption(int k,Pointer p,long size);
        Pointer MaaResourceCreate();
        byte MaaResourceSetOption(Pointer p,int k,Pointer v,long n);
        byte MaaResourceOverridePipeline(Pointer r,String json);
        byte MaaResourceRegisterCustomAction(Pointer r,String name,Reset cb,Pointer data);
        byte MaaContextClearHitCount(Pointer c,String name);
        long MaaResourcePostBundle(Pointer p,String path);
        int MaaResourceStatus(Pointer p,long id);
        void MaaResourceDestroy(Pointer p);
        Pointer MaaCustomControllerCreate(Pointer funcs,Pointer data);
        byte MaaControllerSetOption(Pointer p,int k,Pointer v,long n);
        long MaaControllerPostConnection(Pointer p);
        int MaaControllerStatus(Pointer p,long id);
        void MaaControllerDestroy(Pointer p);
        Pointer MaaTaskerCreate();
        void MaaTaskerDestroy(Pointer p);
        byte MaaTaskerBindController(Pointer t,Pointer c);
        byte MaaTaskerBindResource(Pointer t,Pointer r);
        byte MaaTaskerInited(Pointer t);
        long MaaTaskerAddContextSink(Pointer t,Event cb,Pointer data);
        long MaaTaskerPostTask(Pointer t,String entry,String json);
        long MaaTaskerPostRecognition(Pointer t,String type,String param,Pointer img);

        int MaaTaskerStatus(Pointer t,long id);
        long MaaTaskerPostStop(Pointer t);
        byte MaaTaskerGetTaskDetail(Pointer t,long id,Pointer entry,Pointer ids,Pointer size,Pointer status);
        byte MaaTaskerGetNodeDetail(Pointer t,long id,Pointer name,Pointer reco,Pointer act,Pointer ok);
        byte MaaTaskerGetRecognitionDetail(Pointer t,long id,Pointer name,Pointer algo,Pointer hit,Pointer box,Pointer json,Pointer raw,Pointer draw);
        Pointer MaaImageBufferCreate();
        void MaaImageBufferDestroy(Pointer img);
        byte MaaImageBufferSetRawData(Pointer img,byte[] data,int width,int height,int type);
        Pointer MaaStringBufferCreate();
        byte MaaStringBufferSetEx(Pointer buf,byte[] data,long size);
        Pointer MaaStringBufferGet(Pointer buf);
        void MaaStringBufferDestroy(Pointer buf);
    }

    private static volatile Api loaded;
    private final Api api;
    private final Device input;
    private Memory callbacks;
    private Pointer resource,controller,task,heldFrame;
    private boolean usable(){return input==null||input.live();}
    private Callback[] keep;
    private Event event;
    private Reset reset;
    private volatile boolean enabled;
    private volatile String failure="";
    private volatile int width,height;
    private volatile int supply=-1;
    private volatile boolean allowDecisive;
    private volatile int remaining;
    private volatile int buildBudget;
    public volatile int sent;

    private static synchronized Api load(){
        if(loaded==null){
            System.loadLibrary("MaaFramework");
            Api api=Native.load("MaaFramework",Api.class,Collections.singletonMap(Library.OPTION_STRING_ENCODING,"UTF-8"));
            if(!"v5.16.1".equals(api.MaaVersion())||Native.POINTER_SIZE!=8)throw new IllegalStateException("识别引擎版本不匹配");
            Memory off=new Memory(8);off.clear();
            for(int k:new int[]{2,4,5,6,7})api.MaaGlobalSetOption(k,off,k==4?4:1);
            loaded=api;
        }
        return loaded;
    }
    static String read(InputStream in) throws Exception{
        try(InputStream src=in; ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[16384];int count;
            while((count=src.read(buf))>0)out.write(buf,0,count);
            return out.toString("UTF-8");
        }
    }
    static synchronized File resources(Context c) throws Exception{
        File dir=new File(c.getNoBackupFilesDir(),"ocr-v327-01");
        File marker=new File(dir,".ready");
        if(marker.isFile())return dir;
        dir.mkdirs();
        try(ZipInputStream zip=new ZipInputStream(c.getAssets().open("lady/engine.zip"))){
            byte[] b=new byte[65536];int count;ZipEntry z;
            while((z=zip.getNextEntry())!=null){
                File target=new File(dir,z.getName());
                if(!target.getCanonicalPath().startsWith(dir.getCanonicalPath()+File.separator))throw new IOException("资源路径无效");
                target.getParentFile().mkdirs();
                try(FileOutputStream out=new FileOutputStream(target)){
                    while((count=zip.read(b))>0)out.write(b,0,count);
                }
            }
        }
        marker.createNewFile();
        return dir;
    }
    private static void check(boolean ok,String reason){if(!ok)throw new IllegalStateException(reason);}
    private byte deny(){
        // The controller may still dispatch a blocked action. Keep the reason recorded by inspect().
        if(failure.isEmpty())failure="已拦截配置外的操作";
        enabled=false;
        return 0;
    }
    private byte put(Pointer dest,String s){
        byte[] bytes=s.getBytes(StandardCharsets.UTF_8);
        return api.MaaStringBufferSetEx(dest,bytes,bytes.length);
    }
    private byte send(int x,int y,int X,int Y,int ms){
        if(!enabled||input==null||!input.live()||sent>=2400||ms>5000||ms<0||!failure.isEmpty()||
            x<0||y<0||X<0||Y<0||x>=width||X>=width||y>=height||Y>=height)return deny();
        ++sent;
        if(!input.move(x,y,X,Y,ms))return deny();
        return 1;
    }
    private void pixels(Bitmap src,Pointer target){
        int w=src.getWidth(),h=src.getHeight();
        if(w*h>6000000||w<16||h<16)throw new IllegalArgumentException("画面大小不合适");
        int[] row=new int[w];
        byte[] data=new byte[w*h*3];int j=0;
        for(int y=0;y<h;y++){
            src.getPixels(row,0,w,0,y,w,1);
            for(int p:row){data[j++]=(byte)p;data[j++]=(byte)(p>>>8);data[j++]=(byte)(p>>>16);}
        }
        check(api.MaaImageBufferSetRawData(target,data,w,h,16)!=0,"无法读取画面");
    }
    // Mirror the desktop check on the frame used to recognize the departure button.
    // Retain only a slot number. No screenshot is cached across actions.
    private enum Gauge { HP, SUPPLY, LABEL }
    private static double colorRatio(Bitmap b,int x,int y,int dx,int dy,Gauge gauge){
        int w=b.getWidth(),h=b.getHeight();
        int left=Math.round(x*w/1920f),top=Math.round(y*h/1080f);
        int width=Math.round((x+dx)*w/1920f)-left,height=Math.round((y+dy)*h/1080f)-top;
        int[] region=new int[width*height];
        b.getPixels(region,0,width,left,top,width,height);
        int count=0;
        for(int p:region){
            int red=(p>>16)&255,green=(p>>8)&255,blue=p&255;
            if(gauge==Gauge.HP&&green>red+25&&green>blue+12&&green>120||
               gauge==Gauge.SUPPLY&&blue>red+56&&blue>green+10&&blue>136||
               gauge==Gauge.LABEL&&red>170&&green>170&&blue>170)count++;
        }
        return (double)count/region.length;
    }
    private static boolean wide(Bitmap b){
        return b!=null&&b.getHeight()>=640&&Math.abs((double)b.getWidth()/b.getHeight()-16.0/9)<=.018;
    }
    static boolean practiceHealthy(Bitmap b){
        if(!wide(b))return false;
        for(int i=0;i<6;i++){
            int x=223*i;
            if(colorRatio(b,101+x,638,186,12,Gauge.HP)<.93||
               colorRatio(b,272+x,638,15,12,Gauge.HP)<.85)return false;
        }
        return true;
    }
    static boolean practiceStocked(Bitmap b){
        if(!wide(b))return false;
        for(int i=0;i<6;i++)for(int y:new int[]{700,739})for(int x:new int[]{211,228,246,263,281})
            if(colorRatio(b,x+223*i,y,10,12,Gauge.SUPPLY)<.48)return false;
        return true;
    }
    static int activeFleet(Bitmap b){
        int result=0;
        if(!wide(b))return 0;
        for(int i=0;i<4;i++){
            double ratio=colorRatio(b,116+236*i,145,173,49,Gauge.SUPPLY);
            if(ratio<.12)continue;
            if(ratio<.67||result!=0)return 0;
            result=i+1;
        }
        return result;
    }
    static int sortieSupply(Bitmap b){
        if(b.getHeight()<640||Math.abs((double)b.getWidth()/b.getHeight()-16.0/9)>.018)return -1;
        boolean found=false;
        for(int i=0;i<6;i++){
            int offset=223*i;
            double health=colorRatio(b,101+offset,638,186,12,Gauge.HP);
            if(health<.5){
                if(health>=.12||colorRatio(b,211+offset,700,10,12,Gauge.SUPPLY)>=.39||
                   colorRatio(b,100+offset,685,96,72,Gauge.LABEL)>.45)return i+7;
                if(i==0)return -1;
                continue;
            }
            found=true;
            for(int y:new int[]{700,739})for(int x:new int[]{211,228})
                if(colorRatio(b,x+offset,y,10,12,Gauge.SUPPLY)<.39)return i+1;
        }
        return found?0:-1;
    }
    private byte capture(Pointer arg,Pointer target){
        supply=-1;
        if(input==null||!input.live()||!failure.isEmpty())return 0;
        Bitmap b=null;
        try{
            b=input.frame();
            int w=b.getWidth(),h=b.getHeight();
            if(w<1000||h<640||Math.abs((double)w/h-16.0/9)>0.018||(width!=0&&(w!=width||h!=height))){
                failure="联动需要稳定的 16∶9 横屏，已停止";return 0;
            }
            width=w;height=h;
            if(enabled)supply=sortieSupply(b);
            pixels(b,target);
            return (byte)(input.live()?1:0);
        }catch(Throwable e){failure="读屏失败，已停止";return 0;}
        finally{if(b!=null)b.recycle();}
    }
    private void inspect(Pointer p,String type,String detail,Pointer user){
        if(!enabled||input==null||!(type.endsWith("Action.Starting")||type.endsWith("Recognition.Succeeded")))return;
        try{
            JSONObject data=new JSONObject(detail);
            String name=data.optString("name","");
            if(name.matches(".*(拆船|强化|快速建造|批量建造|重新连接|退出游戏|解装|购买|放弃撤退|任务出错|异常报错|船舱满).*")
                    ||name.matches("(战斗|战役)修理检测(大破|中破).*")
                    ||(!allowDecisive&&name.contains("快速修理"))){
                failure="遇到战损、满舱或未授权操作，已停止";enabled=false;return;
            }
            if(type.endsWith("Action.Starting")){
                if(name.equals("点击开始建造")||name.equals("点击建造按钮")){
                    if(buildBudget<=0){
                        enabled=false;failure="未授权建造或本轮次数已用完，已停止";return;
                    }
                    if(name.equals("点击建造按钮"))buildBudget--;
                }
                if(name.equals("战斗开始出征")){
                    int slot=supply;
                    supply=-1;
                    if(slot!=0){
                        failure=slot>6?"第 "+(slot-6)+" 位耐久异常或正在修理，请核对或换舰":
                            (slot>0?"第 "+slot+" 位油弹不足或读数不清":"未读到出征油弹")+"，请核对补给或换舰";
                        enabled=false;return;
                    }
                }
                if(name.matches("决战(?:修理舰船|[中大]破修理BOSS)[2-4]?")){
                    if(!allowDecisive||remaining<=0){
                        enabled=false;failure="本轮快修额度已用完或未授权，已停止";return;
                    }
                    remaining--;
                }
                if(!name.isEmpty())input.stage(name);
            }
        }catch(Exception e){deny();}
    }
    public Vision(Context context,Device device)throws Exception{this(context,device,0);}
    public Vision(Context context,Device device,int fastBudget)throws Exception{
        check(fastBudget>=0&&fastBudget<=12,"快修上限无效");remaining=fastBudget;
        api=load();input=device;
        try{
            resource=api.MaaResourceCreate();
            check(resource!=null,"未能创建本地资源");
            Memory val=new Memory(4);val.setInt(0,-2);
            api.MaaResourceSetOption(resource,1,val,4);
            reset=(ctx,id,name,action,param,reco,box,data)->{api.MaaContextClearHitCount(ctx,"识别战斗优劣");return 1;};
            check(api.MaaResourceRegisterCustomAction(resource,"clear_node_hit",reset,null)!=0,"资源初始化异常");
            long loadId=api.MaaResourcePostBundle(resource,resources(context).getAbsolutePath());
            check(RunSafety.await(()->api.MaaResourceStatus(resource,loadId),this::usable,40000,"加载本机模型")==3000,"本机模型未载入");
            if(input!=null){
                check(api.MaaResourceOverridePipeline(resource,"{\"识别战斗优劣\":{\"recognition\":\"DirectHit\"}}")!=0,"战斗提示初始化失败");
            }
            BoolFn ok=p->1;
            Fill reject=(a,b)->deny();
            Key key=(k,p)->deny();
            Touch touch=(i,x,y,a,p)->deny();
            Tap noMotion=(x,y,p)->deny();
            keep=new Callback[]{ok,ok,(Fill)(p,b)->put(b,"LadyLex-local"),(Features)p->0L,reject,reject,
                (Fill)this::capture,(Tap)(x,y,p)->send(x,y,x,y,0),(Swipe)(x,y,X,Y,d,p)->send(x,y,X,Y,Math.max(1,d)),
                touch,touch,key,key,reject,key,key,noMotion,noMotion,(Shell)(s,t,p,d)->deny(),ok,(Fill)(p,b)->put(b,"{}")};
            callbacks=new Memory((long)keep.length*Native.POINTER_SIZE);
            for(int i=0;i<keep.length;i++)callbacks.setPointer((long)i*Native.POINTER_SIZE,CallbackReference.getFunctionPointer(keep[i]));
            controller=api.MaaCustomControllerCreate(callbacks,null);
            check(controller!=null,"本机识别控制器未就绪");
            val.setInt(0,720);
            api.MaaControllerSetOption(controller,2,val,4);
            long linkId=api.MaaControllerPostConnection(controller);
            check(RunSafety.await(()->api.MaaControllerStatus(controller,linkId),this::usable,10000,"连接本机识别")==3000,"本机识别连接失败");
            task=api.MaaTaskerCreate();
            check(task!=null&&api.MaaTaskerBindResource(task,resource)!=0&&api.MaaTaskerBindController(task,controller)!=0&&
                api.MaaTaskerInited(task)!=0,"识别任务未就绪");
            if(input!=null){
                event=this::inspect;
                check(api.MaaTaskerAddContextSink(task,event,null)!=0,"安全检查未就绪");
            }
        }catch(Throwable t){close();throw t;}
    }
    public JSONObject scan(Bitmap bitmap)throws Exception{
        JSONObject answer=scanText(bitmap);
        JSONArray cards=ShipCards.read(bitmap,answer.getJSONArray("lines"),b->scanText(b).getJSONArray("lines"));
        if(cards!=null)answer.put("cards",cards);
        JSONObject loot=Trophies.read(bitmap,answer.getJSONArray("lines"));
        if(loot!=null)answer.put("loot",loot);
        return answer;
    }
    // Short numbers are missed by the full-screen text detector. Isolate
    // the coloured ink inside a known slot and recognise the whole row twice.

    JSONObject digits(Bitmap image,int left,int top,int right,int bottom,boolean yellow)throws Exception{

        int w=image.getWidth(),h=image.getHeight();
        int a=Math.round(left*w/1920f),b=Math.round(top*h/1080f);
        int c=Math.round(right*w/1920f),d=Math.round(bottom*h/1080f);
        if(a<0||b<0||c>w||d>h||c-a<8||d-b<12||(c-a)*(d-b)>350000)return null;
        int x1=c,x2=a,y1=d,y2=b,n=0;
        int[] pix=new int[(c-a)*(d-b)];
        image.getPixels(pix,0,c-a,a,b,c-a,d-b);
        for(int y=b;y<d;y++)for(int x=a;x<c;x++){
            int color=pix[(y-b)*(c-a)+x-a],r=(color>>16)&255,g=(color>>8)&255,blue=color&255;

            if(yellow?r>160&&g>107&&blue<110:r>181&&g>181&&blue>181){
                x1=Math.min(x1,x);x2=Math.max(x2,x+1);y1=Math.min(y1,y);y2=Math.max(y2,y+1);n++;
            }
        }
        int ink=y2-y1;

        if(n<14||ink<8||x1<=a||y1<=b||x2>=c||y2>=d)return null;
        String value=null;
        double score=1;
        for(int pad:new int[]{Math.max(2,ink/7),Math.max(4,ink/5)}){
            int x=Math.max(a,x1-pad),y=Math.max(b,y1-pad);
            int dx=Math.min(c,x2+pad)-x,dy=Math.min(d,y2+pad)-y;
            if(dx<16){int more=16-dx;x=Math.max(a,Math.min(x-more/2,c-16));dx=16;}
            if(dy<16){int more=16-dy;y=Math.max(b,Math.min(y-more/2,d-16));dy=16;}
            if(x+dx>c||y+dy>d)return null;
            Bitmap crop=Bitmap.createBitmap(image,x,y,dx,dy);
            JSONArray lines;
            try{lines=scanText(crop,false,true).getJSONArray("lines");}
            finally{if(crop!=image)crop.recycle();}
            if(lines.length()!=1)return null;
            JSONObject line=lines.getJSONObject(0);
            String t=line.getString("text");
            score=Math.min(score,line.getDouble("score"));
            if(!(score>=.91)||!t.matches("0|[1-9][0-9]{0,5}")||value!=null&&!value.equals(t))return null;
            value=t;
        }
        return new JSONObject().put("text",value).put("score",score)
            .put("box",new JSONArray(new int[]{x1,y1,x2-x1,y2-y1}));
    }
    static boolean discardMenu(JSONArray hits)throws Exception{
        boolean reward=false;
        Set<String> labels=new HashSet<>();
        for(int i=0;i<hits.length();i++){
            JSONObject r=hits.getJSONObject(i);
            String s=r.optString("text","").replaceAll("\\s+","");
            if("登录奖励".equals(s))reward=true;
            else if(s.matches(".*(登录|登入|验证码|账号|帐号|密码|隐私政策|用户协议|充值确认|实名认证|实名验证|付款码).*"))
                throw new IllegalArgumentException("账号、协议或支付页面不做识别");
            if(r.optDouble("score",0)>=.83)labels.add(s);
        }
        if(!reward)return false;
        if(labels.containsAll(Arrays.asList("商城","活动","建造","图鉴","好友","战备券","战利品","登录奖励","升级奖励")))return true;
        throw new IllegalArgumentException("账号、协议或支付页面不做识别");
    }
    // Only at the beginning of an explicitly confirmed round. The title
    // detector returns a boolean, never account text, server names or IDs.
    static boolean titleOnly(JSONArray hits,int w,int h)throws Exception{
        if(h<640||h>4320||Math.abs((double)w/h-16.0/9)>.018||hits.length()>45)return false;
        String[] labels={"账号管理","点击换区","进入游戏","适龄提示"};
        int[] xs={66,1360,1590,1792},ys={883,770,901,125};
        boolean[] seen=new boolean[4];
        for(int i=0;i<hits.length();i++){
            JSONObject row=hits.getJSONObject(i);
            String text=row.optString("text","").replaceAll("\\s+","");
            int n=Arrays.asList(labels).indexOf(text);
            if(n<0){
                if(text.matches(".*(账号|帐号|登录|登入|验证|密码|卡密|付款|充值|购买|支付|同意|协议|隐私|授权|实名|手机号|切换|选区|确认|确定|取消|退出|连接失败|重连|重新连接|公告|维护|更新|错误|钻石|未成年|防沉迷|领取|角色创建|绑定|选择服务器).*"))return false;
                continue;
            }
            JSONArray box=row.optJSONArray("box");
            if(seen[n]||!(row.optDouble("score")>=.90)||box==null||box.length()!=4||
                Math.abs(box.getInt(0)*1920.0/w-xs[n])>53||Math.abs(box.getInt(1)*1080.0/h-ys[n])>37||
                box.getInt(2)<=0||box.getInt(3)<=0||box.getInt(0)+box.getInt(2)>w||box.getInt(1)+box.getInt(3)>h)return false;
            seen[n]=true;
        }
        return seen[0]&&seen[1]&&seen[2]&&seen[3];
    }
    static boolean flatFrame(Bitmap b){
        int w=b.getWidth(),h=b.getHeight(),lo=765,hi=0;
        for(int y=h/12;y<11*h/12;y+=Math.max(1,h/33)){
            for(int x=w/5;x<19*w/20;x+=Math.max(1,w/36)){
                int color=b.getPixel(x,y);
                int light=((color>>16)&255)+((color>>8)&255)+(color&255);
                lo=Math.min(lo,light);hi=Math.max(hi,light);
            }
        }
        return hi-lo<25;
    }
    JSONObject startup(Bitmap bitmap)throws Exception{
        JSONObject p=scanText(bitmap,true);
        if(flatFrame(bitmap))p.put("blank",true);
        return p;
    }
    String strip(Bitmap b,int l,int t,int r,int bottom,double score)throws Exception{
        int x=l*b.getWidth()/1920,y=t*b.getHeight()/1080;
        Bitmap tile=Bitmap.createBitmap(b,x,y,r*b.getWidth()/1920-x,bottom*b.getHeight()/1080-y);
        try{
            Bitmap large=Bitmap.createScaledBitmap(tile,(r-l)*2,(bottom-t)*2,true);
            try{
                JSONArray a=scanText(large,false,true).getJSONArray("lines");
                if(a.length()!=1||a.getJSONObject(0).getDouble("score")<score)return null;
                return a.getJSONObject(0).getString("text");
            }finally{if(large!=tile)large.recycle();}
        }finally{tile.recycle();}
    }
    int figure(Bitmap crop)throws Exception{
        JSONArray lines=scanText(crop,false,true).getJSONArray("lines");
        if(lines.length()!=1)return -1;
        JSONObject first=lines.getJSONObject(0);
        String text=first.getString("text");
        return first.getDouble("score")>=.91&&text.matches("[0-9]")?text.charAt(0)-'0':-1;
    }
    private JSONObject scanText(Bitmap bitmap)throws Exception{return scanText(bitmap,false);}
    private JSONObject scanText(Bitmap bitmap,boolean startup)throws Exception{return scanText(bitmap,startup,false);}
    private JSONObject scanText(Bitmap bitmap,boolean startup,boolean direct)throws Exception{
        enabled=false;
        int w=bitmap.getWidth(),h=bitmap.getHeight();
        Pointer image=api.MaaImageBufferCreate(),info=api.MaaStringBufferCreate();
        try{
            pixels(bitmap,image);
            JSONArray out=new JSONArray();
            JSONObject answer=new JSONObject().put("width",w).put("height",h).put("lines",out);
            long id=api.MaaTaskerPostRecognition(task,"OCR","{\"roi\":[0,0,"+w+","+h+"],\"threshold\":0.53,\"only_rec\":"+direct+"}",image);
            try{RunSafety.await(()->api.MaaTaskerStatus(task,id),this::usable,15000,"识别单帧");}
            catch(RunSafety.Ended e){
                // Keep the input alive until native destruction has joined the task.
                heldFrame=image;
                enabled=false;
                api.MaaTaskerPostStop(task);
                throw e;
            }
            Memory ids=new Memory(8*16),size=new Memory(8),reco=new Memory(8);
            size.setLong(0,16);
            if(api.MaaTaskerGetTaskDetail(task,id,null,ids,size,null)==0||size.getLong(0)<1)return answer;
            if(api.MaaTaskerGetNodeDetail(task,ids.getLong(0),null,reco,null,null)==0)return answer;
            if(api.MaaTaskerGetRecognitionDetail(task,reco.getLong(0),null,null,null,null,info,null,null)==0)return answer;
            Pointer raw=api.MaaStringBufferGet(info);
            if(raw==null)return answer;
            JSONArray hits=new JSONObject(raw.getString(0,"UTF-8")).optJSONArray("all");
            if(startup&&hits!=null&&titleOnly(hits,w,h))return answer.put("enter",true);

            if(hits==null||discardMenu(hits))return answer;
            for(int i=0;i<hits.length();i++){
                JSONObject r=hits.getJSONObject(i);
                String s=r.optString("text","").replaceAll("\\s+","");
                if(s.isEmpty()||s.length()>86||r.optDouble("score",0)<.53||s.matches("(?i).*(UID|用户ID|提督名|手机号|[0-9]{10,}|@).*"))continue;
                if(!direct&&input!=null&&input.ownLabel(s,r.getJSONArray("box"),w,h))continue;
                if(out.length()<210)out.put(new JSONObject().put("text",s).put("score",r.getDouble("score")).put("box",r.getJSONArray("box")));
            }
            return answer;
        }finally{
            api.MaaStringBufferDestroy(info);
            if(heldFrame!=image)api.MaaImageBufferDestroy(image);
        }
    }
    public boolean port()throws Exception{
        enabled=false;
        return run("结束开始唤醒",new JSONObject("{\"结束开始唤醒\":{\"action\":\"DoNothing\",\"timeout\":3000,\"next\":[],\"on_error\":[],\"post_wait_freezes\":0}}"));
    }
    private boolean run(String name,JSONObject pipe)throws Exception{
        check(input!=null&&input.live(),"不在游戏前台");
        long id=api.MaaTaskerPostTask(task,name,pipe.toString());
        int status;
        while((status=api.MaaTaskerStatus(task,id))==1000||status==2000){
            if(!input.live()||!failure.isEmpty()){
                enabled=false;
                long halt=api.MaaTaskerPostStop(task);
                RunSafety.await(()->api.MaaTaskerStatus(task,halt),()->true,3500,"停止任务");
                break;
            }
            SystemClock.sleep(100);
        }
        check(failure.isEmpty(),failure);
        return status==3000&&input.live();
    }
    public void execute(Jobs.Job job)throws Exception{
        check(!job.kind.equals("repair")&&!job.kind.equals("finish"),"入浴需独立核对快修开关");
        check(input!=null&&input.live()&&failure.isEmpty(),"已暂停");
        buildBudget=job.kind.equals("build")?job.buildCount:0;
        enabled=true;allowDecisive=job.kind.equals("decisive");
        try{check(run(job.entry,job.pipe),"未识别到预期页面，请检查游戏");}
        finally{enabled=false;allowDecisive=false;buildBudget=0;}
    }
    @Override public void close(){
        enabled=false;
        if(task!=null){api.MaaTaskerDestroy(task);task=null;}
        if(heldFrame!=null){api.MaaImageBufferDestroy(heldFrame);heldFrame=null;}
        if(controller!=null){api.MaaControllerDestroy(controller);controller=null;}
        if(resource!=null){api.MaaResourceDestroy(resource);resource=null;}
        keep=null;reset=null;event=null;
        if(callbacks!=null){callbacks.close();callbacks=null;}
    }
}
