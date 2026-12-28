package io.ladylex.assistant;

import android.os.SystemClock;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;
import java.util.function.IntSupplier;

/** Monotonic limits for native work and foreground waits. Never retries a gesture. */
final class RunSafety {
    private RunSafety(){}
    static final class Gate {
        private final AtomicBoolean queued=new AtomicBoolean();
        boolean enter(){return queued.compareAndSet(false,true);}
        void leave(){queued.set(false);}
    }
    static final class Ended extends IllegalStateException {
        Ended(String message){super(message);}
    }
    static String result(String message,int pages){
        return pages>0?message+" · "+pages+" 页待核对":message;
    }
    static boolean stalled(long now,long start,long limit){return now-start>=limit;}
    static int await(IntSupplier status,BooleanSupplier active,long limit,String name){
        long start=SystemClock.elapsedRealtime();
        while(active.getAsBoolean()&&!Thread.currentThread().isInterrupted()){
            long elapsed=SystemClock.elapsedRealtime()-start;
            if(elapsed>=limit)throw new Ended(name+"超时，已停止本轮");
            int value=status.getAsInt();
            if(value!=1000&&value!=2000)return value;
            SystemClock.sleep(elapsed<180?8:32);
        }
        throw new Ended(name+"已中断");
    }
    static boolean waitFor(BooleanSupplier active,long ms){
        long end=SystemClock.elapsedRealtime()+Math.max(0,ms);
        while(active.getAsBoolean()&&!Thread.currentThread().isInterrupted()){
            long left=end-SystemClock.elapsedRealtime();
            if(left<=0)return true;
            SystemClock.sleep(Math.min(150,left));
        }
        return false;
    }
}
