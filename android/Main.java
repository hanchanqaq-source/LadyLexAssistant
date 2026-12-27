package io.ladylex.assistant;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** An offline WebView serving only compiled-in assets. No phone or game control permission. */
public final class Main extends Activity {
    static final String HOST="appassets.androidplatform.net";
    static final String HOME="https://"+HOST+"/index.html";
    static final String GAME="com.huanmeng.zhanjian2";
    static final String MRA="com.aliothmoon.maafw.mra";
    static final String CERT="0c9aa5ccb97a786dbd3dde22afd3ac54c03e7e8e2f19c8161c0c5b2f202a61ec";
    static final Set<String> SOURCES=new HashSet<>(Arrays.asList(
        "www.jianniang.com","www.taptap.cn","www.zjsnrwiki.com","www.moefantasy.com",
        "www.bilibili.com","github.com","shizuku.rikka.app","creativecommons.org"));
    WebView view;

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
        WebSettings w=view.getSettings();
        w.setAllowFileAccess(false);
        w.setAllowContentAccess(false);
        w.setJavaScriptEnabled(true);
        w.setDomStorageEnabled(true);
        w.setBlockNetworkLoads(true);
        w.setJavaScriptCanOpenWindowsAutomatically(false);
        w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        view.addJavascriptInterface(new Local(),"LadyAndroid");
        view.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r) {
                Uri u=r.getUrl();
                String p=u.getPath();
                if("https".equals(u.getScheme()) && HOST.equals(u.getAuthority()) && p!=null &&
                   p.matches("/(?:assets/)?[a-z0-9-]+\\.(?:html|css|js|svg|png)") && "GET".equals(r.getMethod())){
                    try {
                        InputStream content=getAssets().open(p.substring(1));
                        String type=p.endsWith(".js")?"application/javascript":p.endsWith(".html")?"text/html":
                            p.endsWith(".css")?"text/css":p.endsWith(".svg")?"image/svg+xml":"image/png";
                        return new WebResourceResponse(type,"UTF-8",content);
                    } catch (Exception ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Unavailable",null,
                    new ByteArrayInputStream(new byte[0]));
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
    }

    void notice(String text){Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}

    final class Local {
        @JavascriptInterface public boolean open(String name) {
            if (!"game".equals(name)&&!"mra".equals(name))return false;
            PackageManager pm=getPackageManager();
            String id="game".equals(name)?GAME:MRA;
            if (MRA.equals(id)){
                byte[] digest=new byte[32];
                for(int k=0;k<32;k++)digest[k]=(byte)Integer.parseInt(CERT.substring(k*2,k*2+2),16);
                if(!pm.hasSigningCertificate(id,digest,PackageManager.CERT_INPUT_SHA256))return false;
            }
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
        view.removeJavascriptInterface("LadyAndroid");
        view.destroy();
        super.onDestroy();
    }
}
