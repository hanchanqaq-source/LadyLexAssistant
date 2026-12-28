package io.ladylex.assistant;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

/** A non-exported, one-session foreground service. No recording, files, network or reusable grants. */
public final class ScreenShare extends Service {
    private static final String CHANNEL="game-frame";
    private static final Handler UI=new Handler(Looper.getMainLooper());
    private static volatile Session active;
    private static final java.util.concurrent.ExecutorService cleanup=
        java.util.concurrent.Executors.newSingleThreadExecutor();
    private volatile Session owner;
    static final class Session {
        private volatile Intent grant;
        private final Runnable cancel;
        private final CompletableFuture<ScreenShare> ready=new CompletableFuture<>();
        private MediaProjection projection;
        private VirtualDisplay display;
        private ImageReader frames;

        private volatile boolean closed;
        private Session(Intent grant,Runnable cancel){this.grant=grant;this.cancel=cancel;}
        private void open(ScreenShare service,Point size){
            if(closed||active!=this||service.owner!=this)throw new IllegalStateException("临时共享已结束");
            if(display!=null){
                if(frames.getWidth()!=size.x||frames.getHeight()!=size.y)
                    throw new IllegalStateException("画面尺寸改变，停止共享");
                return;
            }
            if(size.y<640||Math.abs((double)size.x/size.y-16.0/9)>.018||(long)size.x*size.y>6000000)
                throw new IllegalStateException("请使用全屏横向游戏画面");
            Intent once=grant;grant=null;
            if(closed||once==null)throw new IllegalStateException("本轮授权已结束");
            projection=service.getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,once);
            if(projection==null)throw new IllegalStateException("系统没有提供共享画面");
            projection.registerCallback(new MediaProjection.Callback(){
                @Override public void onStop(){if(!closed){cancel.run();finish();}}
            },UI);
            frames=ImageReader.newInstance(size.x,size.y,PixelFormat.RGBA_8888,3);
            display=projection.createVirtualDisplay("太太助手 · 本轮游戏读屏",size.x,size.y,
                service.getResources().getDisplayMetrics().densityDpi,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                frames.getSurface(),null,UI);
            if(display==null)throw new IllegalStateException("共享画面未就绪");
        }
        Bitmap take(Point size,BooleanSupplier sameGame)throws Exception{
            ScreenShare service=ready.get(4,TimeUnit.SECONDS);
            if(!sameGame.getAsBoolean())throw new IllegalStateException("游戏已离开前台");
            synchronized(this){
                open(service,size);
                try(Image ignored=frames.acquireLatestImage()){} // discard any old queued frame
                if(display.getSurface()==null)display.setSurface(frames.getSurface());
            }
            try{
                long until=SystemClock.elapsedRealtime()+2300;
                while(!closed&&SystemClock.elapsedRealtime()<until){
                    if(!sameGame.getAsBoolean())break;
                    synchronized(this){
                        if(closed)break;
                        try(Image frame=frames.acquireLatestImage()){
                            if(frame!=null){
                                Bitmap b=FrameCopy.read(frame,size.x,size.y);
                                return b;
                            }
                        }
                    }
                    SystemClock.sleep(38);
                }
                throw new IllegalStateException("未收到新的游戏画面，停止共享");
            }finally{synchronized(this){if(!closed&&display!=null)display.setSurface(null);}}
        }
        void finish(){
            if(Looper.myLooper()!=Looper.getMainLooper()){UI.post(this::finish);return;}
            if(closed)return;
            closed=true;grant=null;
            ready.completeExceptionally(new IllegalStateException("本轮共享结束"));
            ScreenShare service=ready.isCompletedExceptionally()?null:ready.getNow(null);
            // take() owns the ImageReader while copying. Never make the main
            // looper wait for a bitmap or for the display server's binder.
            cleanup.execute(()->{
                try{
                    synchronized(this){
                        try{if(display!=null)display.release();}catch(RuntimeException ignored){}
                        try{if(frames!=null)frames.close();}catch(RuntimeException ignored){}
                        try{if(projection!=null)projection.stop();}catch(RuntimeException ignored){}
                        display=null;frames=null;projection=null;
                    }
                }finally{
                    UI.post(()->{
                        if(active==this)active=null;
                        if(service!=null&&service.owner==this){
                            service.owner=null;
                            try{service.stopForeground(STOP_FOREGROUND_REMOVE);}
                            finally{service.stopSelf();}
                        }
                    });
                }
            });
        }
    }
    static Session begin(Context context,Intent grant,Runnable cancel){
        if(active!=null||grant==null)throw new IllegalStateException("已有临时共享或未授权");
        Session s=new Session(grant,cancel);active=s;
        try{context.startForegroundService(new Intent(context,ScreenShare.class));}
        catch(RuntimeException e){s.finish();throw e;}
        return s;
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        try{return beginNotification(id);}
        catch(RuntimeException e){
            Session s=active;
            if(s!=null){s.cancel.run();s.finish();}
            stopSelf(id);
            return START_NOT_STICKY;
        }
    }
    private int beginNotification(int id){
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"本轮游戏读屏",NotificationManager.IMPORTANCE_LOW));
        Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("太太助手正在使用临时屏幕共享").setContentText("仅在战舰少女R前台读图。切走或点停止即可结束。")
            .setOngoing(true).setLocalOnly(true).build();
        startForeground(411,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        owner=active;
        if(owner==null||owner.closed){stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
        else owner.ready.complete(this);
        return START_NOT_STICKY;
    }
    @Override public void onDestroy(){
        Session s=owner;owner=null;
        if(s!=null&&!s.closed){s.cancel.run();s.finish();}
        super.onDestroy();
    }
}
