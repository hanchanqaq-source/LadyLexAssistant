package io.ladylex.assistant;

import android.graphics.Bitmap;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONObject;

/** Supports only the class picker inside a verified ship replacement, never a name search. */
final class FleetFilter {
    private static final int[] XS={1064,1243,1421,1600,1778};
    private static final int[] YS={115,211,311,410,510,611,710,809};
    private FleetFilter(){}
    private static boolean control(DailyPage p,boolean yes){
        boolean seen=false;
        for(Inspection.Line line:p.rows){
            if(!line.text.contains(yes?"确定":"取消"))continue;
            // Some recognition engines attach the adjacent check or cross.
            if(seen||line.score<.85||line.y<857||line.y>951||
               line.x<(yes?1567:1179)||line.x>(yes?1770:1428)||
               !line.text.matches(yes?"[√✓✔]?确定":"[xX×✕✖]?取消"))return false;
            seen=true;
        }
        return seen;
    }
    private static int anchors(DailyPage p){
        int n=0;
        for(String label:new String[]{"重巡","航母","战列","装母","潜艇","驱逐","轻母","战巡","航巡","导驱","导战","防战","雷巡","轻巡"})
            if(p.only(label,955,151,1882,649)!=null)n++;
        return n;
    }
    private static int sizes(DailyPage p){
        int n=0;
        for(String label:new String[]{"大型","中型","小型","主力","护卫"})
            if(p.only(label,965,753,1882,850)!=null)n++;
        return n;
    }
    private static boolean clear(DailyPage p){
        return p.safe()&&!p.has("确认|是否|交换|解锁|移除|重置|使用|解除|拆解|替换|警告|上锁|选择装备|重试");
    }
    private static boolean panel(DailyPage p){
        // Only class and size captions at their own heights count. Exclude the
        // translucent underlying grid's sort, class and "全部" labels.
        return clear(p)&&anchors(p)>=7&&sizes(p)>=3&&control(p,true)&&control(p,false)&&
            p.only("全部",969,61,1123,143)!=null&&p.only("全部",969,659,1123,750)!=null;
    }
    static void refine(Vision v,Bitmap b,JSONObject page)throws Exception{
        DailyPage p=new DailyPage(page);
        if(!clear(p)||anchors(p)<7||sizes(p)<3)return;
        if(!control(p,false))refineCaption(v,b,p,"取消",1309,887,1415,950);
        if(!control(p,true))refineCaption(v,b,p,"确定",1679,887,1784,950);
        if(p.only("全部",969,61,1123,143)==null)refineCaption(v,b,p,"全部",1012,84,1114,144);
        if(p.only("全部",969,659,1123,750)==null)refineCaption(v,b,p,"全部",1012,680,1114,741);
    }
    private static void refineCaption(Vision v,Bitmap b,DailyPage p,String word,int x,int y,int right,int bottom)throws Exception{
        Inspection.Line prior=null;
        for(Inspection.Line r:p.rows){
            if(r.y<y-32||r.y>bottom||r.x<x-110||r.x>right)continue;
            if(prior!=null||!r.text.endsWith(word)&&r.score>.88)return;
            prior=r;
        }
        if(!word.equals(v.strip(b,x,y,right,bottom,.93)))return;
        int w=b.getWidth(),h=b.getHeight();
        JSONArray box=new JSONArray(new int[]{x*w/1920,y*h/1080,(right-x)*w/1920,(bottom-y)*h/1080});
        JSONObject row=prior==null?new JSONObject():prior.raw;
        row.put("text",word).put("score",.93).put("box",box);
        if(prior==null)p.page.getJSONArray("lines").put(row);
    }
    static void diagnostics(DailyPage p){
        android.util.Log.i("LadyLexStatus","formation class clear="+clear(p)+" labels="+anchors(p)+"/"+sizes(p)+
            " buttons="+control(p,true)+"/"+control(p,false)+" groups="+
            (p.only("全部",969,61,1123,143)!=null)+"/"+(p.only("全部",969,659,1123,750)!=null));
    }
    static int[] cancel(DailyPage p){
        if(!clear(p)||!control(p,false)||!control(p,true)||anchors(p)<7||sizes(p)<3)return null;
        return new int[]{1351,919};
    }
    static int[] button(DailyPage p,String type){
        if(!type.matches("全部|战巡|航母|战列|驱逐|重巡|轻巡|轻母|装母")||!panel(p))return null;
        Inspection.Line label=p.only(type,945,50,1876,653);
        if(label==null)return null;
        for(int x:XS)for(int y:YS){
            if(y>=710||y==115&&x!=1064||label.x<x-100||label.x>x+38||label.y<y-53||label.y>y+28)continue;
            return new int[]{x,y};
        }
        return null;
    }
    static boolean chosen(DailyPage p,Bitmap frame,String type){
        int[] expected=button(p,type);
        if(expected==null||frame.getHeight()<640||Math.abs(frame.getWidth()*1.0/frame.getHeight()-16./9)>.018)return false;
        boolean found=false,allSizes=false;
        for(int x:XS)for(int y:YS){
            int red=0,blue=0,n=0;
            for(int a=x-64;a<x+64;a+=4)for(int b=y-24;b<y+24;b+=4){
                int color=frame.getPixel(a*frame.getWidth()/1920,b*frame.getHeight()/1080);
                red+=color>>16&255;blue+=color&255;n++;
            }
            if(blue-red<=92*n||blue<=165*n)continue;
            if(x==1064&&y==710){allSizes=true;continue;}
            if(found||expected[0]!=x||expected[1]!=y)return false;
            found=true;
        }
        // The game's default is both "all" tiles. Choosing a class turns
        // both off, including the size tile, and lights only that class.
        return found&&allSizes=="全部".equals(type);
    }
    private static int[] action(Vision v,Vision.Device d,int w,int h,String active,String next)throws Exception{
        int[] before=null;
        for(int tries=0;tries<4;tries++){
            Bitmap frame=d.frame();
            int[] current=null;
            try{
                if(!d.live()||frame.getWidth()!=w||frame.getHeight()!=h)
                    throw new IllegalStateException("舰船筛选画面发生变化");
                JSONObject raw=v.scan(frame);
                refine(v,frame,raw);
                DailyPage p=new DailyPage(raw);
                if(tries==1&&!panel(p))diagnostics(p);
                if(tries==1)android.util.Log.i("LadyLexStatus","formation class panel="+panel(p)+
                    " active="+(button(p,active)!=null)+" selected="+chosen(p,frame,active)+
                    " next="+(next==null||button(p,next)!=null));
                if(chosen(p,frame,active)){
                    if(next!=null)current=button(p,next);
                    else{
                        current=new int[]{1724,919};
                    }
                }
            }finally{frame.recycle();}
            if(current!=null&&Arrays.equals(before,current))return current;
            before=current;
        }
        throw new IllegalStateException("舰种选项未确认，未提交筛选");
    }
    static void apply(Vision v,Vision.Device d,int w,int h,String from,String target)throws Exception{
        if(target.equals(from)||!target.matches("战巡|航母|战列|驱逐|重巡|轻巡|轻母|装母"))
            throw new IllegalStateException("舰种不支持筛选");
        d.stage("筛选"+target);
        Regroup.tap(d,w,h,1746,743,1230);
        if(!"全部".equals(from)){
            int[] reset=action(v,d,w,h,from,"全部");
            Regroup.tap(d,w,h,reset[0],reset[1],810);
        }
        int[] pick=action(v,d,w,h,"全部",target);
        Regroup.tap(d,w,h,pick[0],pick[1],790);
        int[] ok=action(v,d,w,h,target,null);
        Regroup.tap(d,w,h,ok[0],ok[1],1610);
    }
}
