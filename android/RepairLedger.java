package io.ladylex.assistant;

import android.content.SharedPreferences;

/** Across all maps and retries. No rolling daily reset. A lost receipt blocks any further spend. */
final class RepairLedger {
    private final SharedPreferences db;
    RepairLedger(SharedPreferences settings){db=settings;}
    int available(int inventory,int limit,int reserve){
        int spent=db.getInt("spent",0);
        if(limit<1||limit>500||spent<0||spent>=limit||reserve<0||inventory<=reserve||
            inventory>999999||db.contains("pending"))return 0;
        int floor=Math.max(reserve,db.getInt("floor",0));
        return Math.max(0,Math.min(limit-spent,inventory-floor));
    }
    // Call only after confirming an individual repair, the stock and button twice.
    boolean hold(int inventory,int limit,int reserve,int minutes,int rest,boolean substitute,boolean necessary){
        synchronized(RepairLedger.class){
            if(rest<0||rest>2880||minutes<=rest||minutes>7*1440||substitute||!necessary||
                available(inventory,limit,reserve)<1)return false;
            int floor=Math.max(reserve,db.getInt("floor",Math.max(0,inventory-limit)));
            return db.edit().putInt("pending",inventory).putInt("spent",db.getInt("spent",0)+1).putInt("floor",floor).commit();
        }
    }
    boolean receipt(int first,int second){
        synchronized(RepairLedger.class){
            int before=db.getInt("pending",0);
            return before>0&&first==second&&first==before-1&&db.edit().remove("pending").commit();
        }
    }
}
