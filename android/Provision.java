package io.ladylex.assistant;

import android.graphics.Bitmap;
import org.json.*;
import java.util.*;

/** Regular fuel, ammunition and aircraft replacements only, for the six verified slots. */
final class Provision {
    private static Inspection.Line label(DailyPage p,String text,int x,int y){
        Inspection.Line one=null;
        for(Inspection.Line r:p.rows)if(Math.abs(r.x-x)<62&&Math.abs(r.y-y)<30&&r.score>=.82&&
            Chart.normalize(r.text).replace(":","").equals(text)){
            if(one!=null)return null;
            one=r;
        }
        return one;
    }
    static boolean shown(DailyPage p){
        Inspection.Line repair=label(p,"快速修理",758,823),cost=label(p,"补给消耗",1482,182);
        if(repair==null||cost==null||!p.safeExcept(repair,cost)||p.has("确认|确定|取消|是否|警告|弹窗|受损|大破|中破|小破|使用|加速|不足"))return false;
        if(!p.at("出征准备",162,29)||!p.at("快速补给",508,823)||!p.at("综合战力",256,821)||!p.at("装备预览",1010,823)||
           !p.at("燃料",1520,268)||!p.at("弹药",1482,361)||!p.at("铝材",1516,462)||
           !p.at("开始出征",1580,978)||p.count("全部补给")!=1||!p.at("全部补给",1558,708))return false;
        for(int i=0;i<4;i++)if(!p.at((i+1)+"队",179+i*235,146))return false;
        return true;
    }
    private static int need(DailyPage p,int x,int y){
        int value=-1;
        for(Inspection.Line r:p.rows){
            if(Math.abs(r.x-x)>24||Math.abs(r.y-y)>13)continue;
            String s=Chart.normalize(r.text);
            if(!s.matches("[0-9]{1,3}/[1-9][0-9]{0,2}")||value!=-1||r.score<.85)return -1;
            int current=Integer.parseInt(s.substring(0,s.indexOf('/'))),full=Integer.parseInt(s.substring(s.indexOf('/')+1));
            if(full>350||current>full)return -1;
            value=full-current;
        }
        return value;
    }
    private static int quote(DailyPage p,int y,boolean zero){
        int value=-1;
        for(Inspection.Line r:p.rows){
            if(r.x<1514||r.x>1643||Math.abs(r.y-y)>18)continue;
            String t=Chart.normalize(r.text);
            if(value!=-1||r.score<.79)return -1;
            if(zero&&t.matches("0[0-9]{4,6}"))return 0; // a zero immediately next to the blue balance
            if(!t.matches("[0-9]{1,3}(?:[!丨|/I][0-9.Kk]*)?"))return -1;
            value=Integer.parseInt(t.split("[!丨|/I]")[0]);
        }
        return value;
    }
    static int[] cost(DailyPage p,Passage plan)throws Exception{
        if(!shown(p))return null;
        int fuel=0,ammo=0;
        for(int i=0;i<6;i++){
            int x=96+223*i;
            if(plan!=null){
                int matched=0;
                String name=Passage.normalize(plan.roster.getJSONObject(i).getString("name"));
                for(Inspection.Line r:p.rows)if(r.x>=x-14&&r.x<=x+163&&Math.abs(r.y-599)<14&&r.score>.83&&
                    Passage.normalize(r.text).equals(name))matched++;
                if(matched!=1)return null;
            }
            int f=need(p,x,731),a=need(p,x,668);
            if(a<0||f<0)return null;
            ammo+=a;fuel+=f;
        }
        int aluminium=quote(p,504,true);
        return fuel<=600&&ammo<=750&&aluminium>=0&&aluminium<=250&&fuel+ammo+aluminium>0&&
            quote(p,314,false)==fuel&&quote(p,410,false)==ammo?new int[]{fuel,ammo,aluminium}:null;
    }
    static void replenish(Passage plan,Vision vision,Vision.Device d,Inspection nav)throws Exception{
        int[] before=null;
        for(int n=0;n<2;n++){
            Bitmap b=d.frame();
            DailyPage p;
            try{
                if(Vision.activeFleet(b)!=plan.fleet)throw new IllegalStateException("补给队号不符");
                p=new DailyPage(vision.scan(b));
            }finally{b.recycle();}
            int[] due=cost(p,plan);
            if(due==null||n>0&&!Arrays.equals(before,due))throw new IllegalStateException("舰名、油弹缺口或报价未核对，未补给");
            before=due;
        }
        d.stage("补给本队");
        android.util.Log.i("LadyLexStatus","passage stock fuel="+before[0]+" ammo="+before[1]+" aircraft="+before[2]);
        nav.sync(); // recover navigation dimensions, verify the quote on the last frame as well
        Bitmap b=d.frame();
        DailyPage last;
        try{
            last=new DailyPage(vision.scan(b));
            if(Vision.activeFleet(b)!=plan.fleet||!Arrays.equals(before,cost(last,plan)))throw new IllegalStateException("补给报价变化，未补给");
        }finally{b.recycle();}
        int x=Math.round(1635*last.page.getInt("width")/1920f),y=Math.round(732*last.page.getInt("height")/1080f);
        if(!d.live()||!d.move(x,y,x,y,0)||!RunSafety.waitFor(d::live,2530))throw new IllegalStateException("补给中断，未重复提交");
        DailyPage result=new DailyPage(nav.sync());
        if(shown(result))nav.step("leaveSupply");
        else if(!Arena.prepPage(result))throw new IllegalStateException("未核对补给结果，未重复提交");
    }
}
