package io.ladylex.assistant;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** Local UI shared by the offline and opt-in builds. The ordinary APK has no service. */
public final class Main extends Activity {
    static final String HOST="appassets.androidplatform.net";
    static final String HOME="https://"+HOST+"/index.html";
    static final String GAME="com.huanmeng.zhanjian2";
    static final String GAME_CERT="d1bb98fb4b132df9d55c5f8ea23971028403d9d6f12216b95e8c6505599ebe42";
    static final String MRA="com.aliothmoon.maafw.mra";
    static final String LINKED_APP="io.ladylex.link";
    static final String CERT="0c9aa5ccb97a786dbd3dde22afd3ac54c03e7e8e2f19c8161c0c5b2f202a61ec";
    static final Set<String> SOURCES=new HashSet<>(Arrays.asList(
        "www.jianniang.com","www.taptap.cn","www.zjsnrwiki.com","www.moefantasy.com",
        "www.bilibili.com","github.com","shizuku.rikka.app","creativecommons.org"));
    WebView view;
    static final int PHOTO=409;
    static final int PORT_FILE=410;
    private final ExecutorService reader=Executors.newSingleThreadExecutor();
    private volatile boolean reading,visible,loaded,closed;
    interface Link {
        void start(String type,JSONObject plan,Intent permission)throws Exception;
        void test(Main caller);
        void cancel(String why);
        boolean busy();
    }
    static volatile Link service;
    private static final int SCREEN=411;
    private Pending pending;
    private final class Pending {
        final Link link;
        final String type;
        final JSONObject plan;
        final long until=SystemClock.elapsedRealtime()+120000;
        Pending(Link link,String type,JSONObject plan){this.link=link;this.type=type;this.plan=plan;}
        void launch(Intent permission){
            try{
                if(!visible||closed||!loaded||reading||link!=service||link.busy()||SystemClock.elapsedRealtime()>=until)
                    throw new IllegalStateException();
                PackageManager pm=getPackageManager();
                Intent launch=pm.getLaunchIntentForPackage(GAME);
                if(launch==null||!verified(pm,GAME,GAME_CERT)){notice("未找到签名匹配的战舰少女R国服官网版");return;}
                link.start(type,plan,permission);
                try{startActivity(launch);}
                catch(Exception e){link.cancel("无法打开游戏，已停止");}
            }catch(Exception e){notice("本轮参数或授权已失效，请重新核对");}
        }
    }
    // Kept only until the user returns to this app. Never persist full OCR results.
    private static JSONArray pageBatch;
    private static String lastResult="";
    private static final JSONArray receipts=new JSONArray();
    static void receipt(String name){
        if(("sign".equals(name)||"mail".equals(name))&&receipts.length()<2)
            receipts.put(new JSONArray().put(name).put(System.currentTimeMillis()));
        if(active!=null)active.receive();
    }
    private static long expires;
    private static Main active;
    static void deliver(JSONArray pages,String note){
        if(pages!=null&&pages.length()>0){pageBatch=pages;expires=SystemClock.elapsedRealtime()+15*60000;}
        if(note!=null&&!note.isEmpty())lastResult=note;
        if(active!=null)active.receive();
    }
    void receive(){
        if(!visible||!loaded||closed)return;
        while(receipts.length()>0){
            JSONArray r=receipts.optJSONArray(0);
            view.evaluateJavascript("window.onLadyReceipt("+JSONObject.quote(r.optString(0))+","+r.optLong(1)+")",null);
            receipts.remove(0);
        }
        if(pageBatch!=null){
            if(SystemClock.elapsedRealtime()<=expires)
                view.evaluateJavascript((pageBatch.optJSONObject(0)!=null&&"team".equals(pageBatch.optJSONObject(0).optString("kind"))?
                    "window.onLadyFleet":"window.onLadyScan")+"(JSON.parse("+JSONObject.quote(pageBatch.toString())+"))",null);
            pageBatch=null;
        }
        if(!lastResult.isEmpty()){
            view.evaluateJavascript("window.onLadyResult("+JSONObject.quote(lastResult)+")",null);
            lastResult="";
        }
    }
    static long dailyDate(){return (System.currentTimeMillis()+5L*3600000L)/86400000L;}
    static String orderState(android.content.SharedPreferences db){
        if(db.contains("before"))return "pending";
        return db.getLong("day",0)==dailyDate()&&db.getInt("orders",0)>0?"sent":"open";
    }
    boolean linked(){return LINKED_APP.equals(getPackageName());}
    private Intent pairedApp(){
        if(linked()||closed)return null;
        try{
            PackageManager pm=getPackageManager();
            if(pm.checkSignatures(getPackageName(),LINKED_APP)!=PackageManager.SIGNATURE_MATCH)return null;
            return pm.getLaunchIntentForPackage(LINKED_APP);
        }catch(Exception e){return null;}
    }
    static boolean verified(PackageManager pm,String id,String cert){
        byte[] digest=new byte[32];
        for(int k=0;k<32;k++)digest[k]=(byte)Integer.parseInt(cert.substring(k*2,k*2+2),16);
        return pm.hasSigningCertificate(id,digest,PackageManager.CERT_INPUT_SHA256);
    }

    @SuppressLint("SetJavaScriptEnabled")
    static void configure(WebView view){
        WebSettings w=view.getSettings();
        w.setAllowFileAccess(false);
        w.setAllowContentAccess(false);
        w.setJavaScriptEnabled(true);
        w.setDomStorageEnabled(true);
        w.setBlockNetworkLoads(true);
        w.setJavaScriptCanOpenWindowsAutomatically(false);
        w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    }
    static WebResourceResponse asset(Context context,WebResourceRequest r){
        Uri u=r.getUrl();
        String p=u.getPath();
        if("https".equals(u.getScheme()) && HOST.equals(u.getAuthority()) && p!=null &&
           p.matches("/(?:assets/)?[a-z0-9-]+\\.(?:html|css|js|svg|png)") && "GET".equals(r.getMethod())){
            try {
                InputStream content=context.getAssets().open(p.substring(1));
                String type=p.endsWith(".js")?"application/javascript":p.endsWith(".html")?"text/html":
                    p.endsWith(".css")?"text/css":p.endsWith(".svg")?"image/svg+xml":"image/png";
                return new WebResourceResponse(type,"UTF-8",content);
            } catch (Exception ignored) {}
        }
        return new WebResourceResponse("text/plain","UTF-8",404,"Unavailable",null,
            new ByteArrayInputStream(new byte[0]));
    }
    @SuppressLint({"SetJavaScriptEnabled","AddJavascriptInterface"})
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view=new WebView(this);
        view.setBackgroundColor(Color.rgb(241,245,250));
        setContentView(view);
        if(Build.VERSION.SDK_INT>=35) {
            view.setOnApplyWindowInsetsListener((v,i)->{
                Insets pad=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(pad.left,pad.top,pad.right,pad.bottom);
                return i;
            });
        }
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().setNavigationBarColor(Color.WHITE);
        configure(view);
        view.addJavascriptInterface(new Local(),"LadyAndroid");
        view.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){
                if(HOME.equals(url)){loaded=true;receive();}
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r) {
                return asset(Main.this,r);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r) {
                Uri u=r.getUrl();
                if (HOME.equals(u.toString()))return false;
                if(r.hasGesture() && r.isForMainFrame() && "https".equals(u.getScheme()) && SOURCES.contains(u.getAuthority())){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));}
                    catch(Exception e){notice("没有可打开链接的浏览器");}
                }
                return true;
            }
        });
        view.loadUrl(HOME);
        if(state==null)shared(getIntent());
    }

    void notice(String text){Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}
    @Override public void onResume(){
        super.onResume();active=this;visible=true;receive();
        if(loaded)view.evaluateJavascript("window.onLadyResume && window.onLadyResume()",null);
    }
    @Override public void onPause(){visible=false;if(active==this)active=null;super.onPause();}
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        shared(intent);
    }
    private void shared(Intent intent){
        if(intent==null||!Intent.ACTION_SEND.equals(intent.getAction())||intent.getType()==null||
                !intent.getType().startsWith("image/"))return;
        try{
            Uri uri=intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if(uri==null||!"content".equals(uri.getScheme())||(intent.getFlags()&Intent.FLAG_GRANT_READ_URI_PERMISSION)==0){
                notice("请从相册重新选择截图");return;
            }
            readImages(Arrays.asList(uri));
        }catch(RuntimeException e){notice("图片分享无效，请在太太里选择截图");}
    }
    private void readImages(List<Uri> uris){
        if(reading||service!=null&&service.busy()){notice("请等待上一轮完成");return;}
        if(uris.isEmpty()||uris.size()>16){notice("一次请选择 1 至 16 张截图");return;}
        reading=true;notice("正在本机识别 "+uris.size()+" 张截图");
        reader.execute(()->{
            JSONArray pages=new JSONArray();
            String error="";
            try(Vision v=new Vision(getApplicationContext(),null)){
                for(Uri uri:uris){
                    if(closed)break;
                    Bitmap b=null;
                    try{
                        b=Pictures.open(getContentResolver(),uri);
                        pages.put(v.scan(b));
                    }catch(Exception e){error="有截图无效或含登录、协议等信息，已跳过";}
                    finally{if(b!=null)b.recycle();}
                }
            }catch(Throwable t){error="本机识别未完成，请检查可用内存与系统版本";}
            final String msg=error;
            runOnUiThread(()->{
                reading=false;
                if(closed)return;
                if(!msg.isEmpty())notice(msg);
                deliver(pages,null);
            });
        });
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==SCREEN){
            final Pending start=pending;
            pending=null;
            if(start!=null&&result==RESULT_OK&&data!=null)view.post(()->start.launch(data));
            else notice("未授权本轮屏幕共享，未启动任务");
            return;
        }
        if(code==PORT_FILE){
            if(result==RESULT_OK&&data!=null&&data.getData()!=null)readInventory(data.getData());
            return;
        }
        if(code!=PHOTO||result!=RESULT_OK||data==null)return;
        List<Uri> list=new ArrayList<>();
        if(data.getClipData()!=null){
            ClipData clip=data.getClipData();
            for(int i=0;i<Math.min(17,clip.getItemCount());i++)list.add(clip.getItemAt(i).getUri());
        }else if(data.getData()!=null)list.add(data.getData());
        readImages(list);
    }

    private void readInventory(Uri uri){
        if(reading||closed||!"content".equals(uri.getScheme())||service!=null&&service.busy()){
            notice("文件不可用或还有任务在执行");return;
        }
        reading=true;
        reader.execute(()->{
            try(InputStream in=getContentResolver().openInputStream(uri);
                ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                if(in==null)throw new IllegalArgumentException();
                byte[] block=new byte[8192];
                int len;
                while((len=in.read(block))!=-1){
                    if(closed||len==0||buf.size()+len>4500000)throw new IllegalArgumentException();
                    buf.write(block,0,len);
                }
                String raw=new String(buf.toByteArray(),StandardCharsets.UTF_8);
                if(raw.length()>1500000||!raw.trim().startsWith("{"))throw new IllegalArgumentException();
                final String quoted=JSONObject.quote(raw).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
                runOnUiThread(()->{
                    reading=false;
                    if(loaded&&!closed&&HOME.equals(view.getUrl()))view.evaluateJavascript("window.onPortFile("+quoted+")",null);
                });
            }catch(Exception ignored){runOnUiThread(()->{reading=false;if(!closed)notice("不能读取盘点文件，请选择太太的 JSON 盘点");});}
        });
    }

    final class Local {
        @JavascriptInterface public String mode(){return linked()?"linked":"offline";}
        @JavascriptInterface public String todayOrder(){
            return linked()?orderState(getSharedPreferences("daily-limits",Context.MODE_PRIVATE)):"";
        }
        @JavascriptInterface public boolean connected(){return linked()&&service!=null;}
        @JavascriptInterface public boolean portFile(){
            if(closed||reading||!visible||!loaded||service!=null&&service.busy())return false;
            runOnUiThread(()->{
                if(!visible||closed||!view.hasWindowFocus())return;
                Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/json","text/plain","application/octet-stream"})
                    .putExtra(Intent.EXTRA_LOCAL_ONLY,true).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try{startActivityForResult(picker,PORT_FILE);}
                catch(Exception e){notice("本机文件选择器不可用");}
            });
            return true;
        }
        @JavascriptInterface public boolean hasLinked(){return pairedApp()!=null;}
        @JavascriptInterface public boolean openLinked(){
            if(!visible||reading||!loaded||pairedApp()==null)return false;
            runOnUiThread(()->{
                if(!visible||closed||!view.hasWindowFocus())return;
                try{
                    Intent app=pairedApp();
                    if(app==null)throw new IllegalStateException();
                    startActivity(app);
                }catch(Exception e){notice("请确认已安装同一签名的太太联动版");}
            });
            return true;
        }
        @JavascriptInterface public boolean photos(){
            if(reading||closed||!visible)return false;
            runOnUiThread(()->{
                if(!visible)return;
                Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try{startActivityForResult(picker,PHOTO);}
                catch(Exception e){notice("系统选图器不可用，可在相册中分享截图");}
            });
            return true;
        }
        @JavascriptInterface public void settings(){
            if(!linked()||!visible)return;
            runOnUiThread(()->{
                if(!visible)return;
                try{startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));}
                catch(Exception e){notice("请在系统设置中手动查看无障碍服务");}
            });
        }
        @JavascriptInterface public void testCard(){
            if(!linked())return;
            runOnUiThread(()->{
                Link link=service;
                if(visible&&loaded&&!closed&&pending==null&&!reading&&view.hasWindowFocus()&&link!=null&&!link.busy())
                    link.test(Main.this);
            });
        }
        @JavascriptInterface public boolean startLocal(String raw){
            if(!linked()||!visible||!loaded||reading||closed||service==null||raw==null||raw.length()>8192)return false;
            Link target=service;
            if(target.busy()||pending!=null)return false;
            runOnUiThread(()->{
                if(!visible||closed||service!=target||target.busy()||pending!=null||!view.hasWindowFocus())return;
                try{
                    JSONObject request=new JSONObject(raw);
                    boolean mirror=Boolean.TRUE.equals(request.opt("mirror"));
                    if(request.length()!=(mirror?4:3)||!Boolean.TRUE.equals(request.get("confirmed")))throw new IllegalArgumentException();
                    String type=request.getString("type");
                    JSONObject plan=request.getJSONObject("plan");
                    if(!(("scan".equals(type)||"tour".equals(type)||"supplies".equals(type)||"shelf".equals(type)||"portCheck".equals(type)||"fleetRead".equals(type))&&plan.length()==0)&&!"run".equals(type)&&!"daily".equals(type)&&!"waitVoyage".equals(type))throw new IllegalArgumentException();
                    Pending job=new Pending(target,type,plan);
                    if(!mirror){job.launch(null);return;}
                    if(!"portCheck".equals(type)&&!"daily".equals(type)&&!"fleetRead".equals(type)&&!"waitVoyage".equals(type))throw new IllegalArgumentException();
                    pending=job;
                    startActivityForResult(getSystemService(android.media.projection.MediaProjectionManager.class)
                        .createScreenCaptureIntent(),SCREEN);
                }catch(Exception e){pending=null;notice("本轮参数未通过本机校验，请检查勾选项");}
            });
            return true;
        }
        @JavascriptInterface public void stopLocal(){
            if(!linked()||!visible)return;
            runOnUiThread(()->{if(service!=null)service.cancel("你已停止任务");});
        }
        @JavascriptInterface public boolean open(String name) {
            if (!"game".equals(name)&&!"mra".equals(name))return false;
            PackageManager pm=getPackageManager();
            String id="game".equals(name)?GAME:MRA;
            if(!verified(pm,id,MRA.equals(id)?CERT:GAME_CERT))return false;
            Intent target=pm.getLaunchIntentForPackage(id);
            if(target==null)return false;
            runOnUiThread(()->{
                try{startActivity(target);}catch(Exception e){notice("暂时无法打开应用");}
            });
            return true;
        }

        @JavascriptInterface public void copy(String text){
            if(text==null||text.length()>250000)return;
            runOnUiThread(()->{
                ClipboardManager m=(ClipboardManager)getSystemService(Context.CLIPBOARD_SERVICE);
                m.setPrimaryClip(ClipData.newPlainText("太太",text));
            });
        }
    }

    @Override public void onBackPressed(){
        view.evaluateJavascript("window.ladyBack ? window.ladyBack() : false",
            value->{if(!"true".equals(value))finish();});
    }
    @Override public void onDestroy(){
        closed=true;pending=null;reader.shutdownNow();
        if(active==this)active=null;
        view.removeJavascriptInterface("LadyAndroid");
        view.destroy();
        super.onDestroy();
    }
}
