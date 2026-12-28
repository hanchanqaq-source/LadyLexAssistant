package io.ladylex.assistant;

import android.graphics.Bitmap;
import java.util.Arrays;

/** Supports only the class picker inside a verified ship replacement, never a name search. */
final class FleetFilter {
    private static final int[] XS={1064,1243,1421,1600,1778};
    private static final int[] YS={115,211,311,410,510,611,710,809};
    private FleetFilter(){}
    private static boolean panel(DailyPage p){
        if(!p.safe()||p.has("确认|是否|交换|解锁|移除|重置|使用|解除|拆解|替换|警告|上锁|选择装备|重试"))return false;
        for(String label:new String[]{"重巡","航母","战列","装母","潜艇","驱逐","轻母","等级已满","类型"})
            if(p.only(label,930,0,1882,854)==null)return false;
        return p.count("取消")==1&&p.count("确定")==1&&p.only("确定",1597,851,1838,990)!=null&&
               p.only("取消",989,851,1524,990)!=null;
    }
    static int[] cancel(DailyPage p){
        if(!panel(p))return null;
        Inspection.Line exit=p.only("取消",989,851,1524,990);
        return new int[]{(int)exit.x+39,(int)exit.y+20};
    }
    static int[] button(DailyPage p,String type){
        if(!type.matches("全部|战巡|航母|战列|驱逐|重巡|轻巡|轻母")||!panel(p))return null;
        Inspection.Line label=p.only(type,945,50,1876,850);
        if(label==null)return null;
        for(int x:XS)for(int y:YS){
            if(y==710&&x==1064||label.x<x-100||label.x>x+38||label.y<y-53||label.y>y+28)continue;
            return new int[]{x,y};
        }
        return null;
    }
    static boolean chosen(DailyPage p,Bitmap frame,String type){
        int[] expected=button(p,type);
        if(expected==null||frame.getHeight()<640||Math.abs(frame.getWidth()*1.0/frame.getHeight()-16./9)>.018)return false;
        boolean found=false;
        for(int x:XS)for(int y:YS){
            if(x==1064&&y==710)continue;
            int red=0,blue=0,n=0;
            for(int a=x-64;a<x+64;a+=4)for(int b=y-24;b<y+24;b+=4){
                int color=frame.getPixel(a*frame.getWidth()/1920,b*frame.getHeight()/1080);
                red+=color>>16&255;blue+=color&255;n++;
            }
            if(blue-red<=92*n||blue<=165*n)continue;
            if(found||expected[0]!=x||expected[1]!=y)return false;
            found=true;
        }
        return found;
    }
    private static int[] action(Vision v,Vision.Device d,int w,int h,String active,String next)throws Exception{
        int[] before=null;
        for(int tries=0;tries<4;tries++){
            Bitmap frame=d.frame();
            int[] current=null;
            try{
                if(!d.live()||frame.getWidth()!=w||frame.getHeight()!=h)
                    throw new IllegalStateException("舰船筛选画面发生变化");
                DailyPage p=new DailyPage(v.scan(frame));
                if(chosen(p,frame,active)){
                    if(next!=null)current=button(p,next);
                    else{
                        Inspection.Line ok=p.only("确定",1597,851,1838,990);
                        current=new int[]{(int)ok.x+36,(int)ok.y+21};
                    }
                }
            }finally{frame.recycle();}
            if(current!=null&&Arrays.equals(before,current))return current;
            before=current;
        }
        throw new IllegalStateException("舰种选项未确认，未提交筛选");
    }
    static void apply(Vision v,Vision.Device d,int w,int h,String from,String target)throws Exception{
        if(target.equals(from)||!target.matches("战巡|航母|战列|驱逐|重巡|轻巡|轻母"))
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
