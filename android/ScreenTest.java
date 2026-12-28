package io.ladylex.assistant;

import android.accessibilityservice.AccessibilityService;
import android.graphics.*;
import android.hardware.HardwareBuffer;
import android.os.Handler;
import android.os.Looper;
import android.view.*;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.ImageView;
import java.util.concurrent.Executor;
import org.json.JSONArray;

/** Compare a generated reference with an accessibility screenshot of this app's own test card. */
final class ScreenTest implements Runnable {
    private static final String[] WORDS={"港区资源","日常任务","历史战役"};
    private final Main activity;
    private final GameService service;
    private final Executor worker;
    private final Runnable done;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ImageView card;
    private Bitmap reference;
    private boolean finished;
    ScreenTest(Main a,GameService svc,Executor executor,Runnable end){
        activity=a;service=svc;worker=executor;done=end;card=new ImageView(a);
    }
    public void run(){
        try{showCard();}
        catch(RuntimeException|OutOfMemoryError error){finish("测试卡无法显示，请检查可用内存");}
    }
    private void showCard(){
        reference=Bitmap.createBitmap(1280,720,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(reference);
        Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        c.drawColor(0xff0f335d);
        p.setColor(0xff19b896);c.drawRect(0,0,100,720,p);
        p.setColor(0xffffc867);c.drawRect(1180,0,1280,720,p);
        p.setTextSize(64);p.setColor(Color.WHITE);p.setTextAlign(Paint.Align.CENTER);
        for(int i=0;i<3;i++)c.drawText(WORDS[i],640,210+i*170,p);
        card.setScaleType(ImageView.ScaleType.FIT_CENTER);
        card.setBackgroundColor(0xff0f335d);card.setImageBitmap(reference);card.setClickable(true);
        activity.addContentView(card,new ViewGroup.LayoutParams(-1,-1));
        main.postDelayed(this::capture,800);
        main.postDelayed(()->finish("读屏自检超时"),15000);
    }
    private boolean own(){
        if(finished||Main.service!=service||!card.isShown()||!card.hasWindowFocus()||
           activity.isDestroyed()||activity.isFinishing()||card.getWidth()<300)return false;
        try{
            AccessibilityNodeInfo root=service.getRootInActiveWindow();
            if(root==null)return false;
            try{return Main.LINKED_APP.contentEquals(String.valueOf(root.getPackageName()));}
            finally{root.recycle();}
        }catch(RuntimeException ex){return false;}
    }
    private void capture(){
        if(!own()){finish("太太不在前台，取消自检");return;}
        try{
            service.takeScreenshot(Display.DEFAULT_DISPLAY,service.getMainExecutor(),new AccessibilityService.TakeScreenshotCallback(){
                public void onFailure(int code){finish("系统未返回测试卡 · "+code);}
                public void onSuccess(AccessibilityService.ScreenshotResult result){
                    try(HardwareBuffer buf=result.getHardwareBuffer()){
                        if(!own()||(buf.getUsage()&HardwareBuffer.USAGE_PROTECTED_CONTENT)!=0)
                            throw new IllegalStateException();
                        Bitmap wrapped=Bitmap.wrapHardwareBuffer(buf,result.getColorSpace());
                        if(wrapped==null)throw new IllegalStateException();
                        Bitmap image;
                        try{image=wrapped.copy(Bitmap.Config.ARGB_8888,false);}
                        finally{wrapped.recycle();}
                        if(image==null)throw new IllegalStateException();
                        Bitmap source=reference;
                        try{worker.execute(()->compare(source,image));}
                        catch(RuntimeException|OutOfMemoryError stopped){image.recycle();throw stopped;}
                    }catch(RuntimeException|OutOfMemoryError e){finish("无法读取测试卡");}
                }
            });
        }catch(RuntimeException e){finish("读屏自检未启动");}
    }
    private int count(Vision v,Bitmap b)throws Exception{
        JSONArray rows=v.scan(b).getJSONArray("lines");
        int n=0;
        for(String word:WORDS)for(int i=0;i<rows.length();i++)
            if(word.equals(rows.getJSONObject(i).optString("text"))){n++;break;}
        return n;
    }
    private void compare(Bitmap source,Bitmap image){
        try(Vision v=new Vision(service,null)){
            int expected=count(v,source);
            boolean blank=Vision.flatFrame(image);
            int actual=blank?0:count(v,image);
            main.post(()->finish("原图 "+expected+"/3 · 无障碍截图 "+(blank?"全黑或纯色":actual+"/3")));
        }catch(Throwable e){main.post(()->finish("测试卡识别失败"));}
        finally{image.recycle();}
    }
    private void finish(String message){
        if(finished)return;
        finished=true;
        main.removeCallbacksAndMessages(null);
        card.setImageDrawable(null);reference=null;
        if(card.getParent() instanceof ViewGroup)((ViewGroup)card.getParent()).removeView(card);
        done.run();
        android.util.Log.i("LadyLexStatus","test "+message);
        Main.deliver("","读屏自检 · "+message);
    }
}
