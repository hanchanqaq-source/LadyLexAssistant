package io.ladylex.assistant;

import android.content.Context;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Recognise the chapter and the state of a specific expedition, never an idle dispatch or cancellation. */
final class Voyages {
    private final String[][] routes=new String[11][4];
    Voyages(Context context)throws Exception{
        String file=Vision.read(context.getAssets().open("catalog.js"));
        JSONArray table=new JSONObject(file.substring(file.indexOf("window.CATALOG=")+15,file.lastIndexOf(';'))).getJSONArray("expeditions");
        for(int i=0;i<table.length();i++){
            JSONArray row=table.getJSONArray(i);
            String[] code=row.getString(0).split("-");
            routes[Integer.parseInt(code[0])][Integer.parseInt(code[1])-1]=row.getString(1);
        }
    }
    static String chapterName(int ch){return "第"+"〇一二三四五六七八九十".charAt(ch)+"章";}
    static int label(DailyPage page,int chapter){
        Inspection.Line row=page.only(chapterName(chapter),16,112,358,912);
        return row==null?-1:(int)Math.round(row.y+21);
    }
    static boolean list(DailyPage p){
        if(!p.safe()||p.has("确认|确定|是否|警告|继续远征|点击继续|退出|中止|^取消$"))return false;
        int x=300;
        for(String tab:new String[]{"出征","演习","远征","战役","决战"}){
            if(!p.at(tab,x,22))return false;
            x+=248;
        }
        int chapters=0;
        for(int i=1;i<=10;i++)if(label(p,i)>0)chapters++;
        return chapters>=2&&p.count("派遣舰队")>=2;
    }
    int chapter(DailyPage page){
        if(!list(page))return -1;
        int detected=-1;
        for(int c=1;c<routes.length;c++){
            int found=0;
            for(int i=0;i<4;i++)if(routes[c][i]!=null&&page.at(routes[c][i],512,170+i*214))found++;
            if(found>=2){
                // The status control may cover the active yellow tab. Three catalog
                // names on their own rows still identify that chapter unambiguously.
                if(detected>0||found<3&&label(page,c)<0)return -1;
                detected=c;
            }
        }
        return detected;
    }
    boolean reward(DailyPage p,int c,int i){
        int y=i*214;
        return chapter(p)==c&&p.at(routes[c][i],512,170+y)&&p.at("已完成",1352,176+y)&&
            p.at("00:00:00",1603,166+y)&&p.at("收获奖励",1661,269+y)&&
            p.only("远征取消",1490,210+y,1810,326+y)==null;
    }
    boolean departed(DailyPage p,int c,int i){
        int y=i*214;
        return chapter(p)==c&&p.at(routes[c][i],512,170+y)&&
            p.rows.stream().filter(r->r.score>.82&&r.text.matches("远征中[.。…]{0,4}")&&
                r.x>1210&&r.x<1450&&r.y>=129+y&&r.y<215+y).count()==1&&
            countdown(p,i)>0&&p.only("远征取消",1520,220+y,1800,328+y)!=null&&
            p.only("收获奖励",1500,212+y,1830,325+y)==null;
    }
    static boolean summary(DailyPage p){
        // The item name can also occur in spending dialogs. Only a verified
        // expedition report may show it in the item award strip.
        Inspection.Line drop=p.only("快速修理工具",962,625,1785,728);
        if(!p.safeExcept(drop)||p.has("是否|确认|取消|确定|警告|继续使用|使用|再次|中止")||
            !p.at("远征完成",844,43)||!p.has("升级剩余经验")||!p.has("^获得资源[:：]?$")||
            !p.has("^获得道具[:：]?$"))return false;
        int result=0,next=0;
        for(Inspection.Line r:p.rows){
            if(r.score<.83)continue;
            if(r.text.matches("^远征(大)?成功[！!。]?$")&&r.x>1000&&r.x<1550&&r.y>274&&r.y<519)result++;
            if(r.text.matches("点击继续[.。…]{0,4}")&&r.x>1440&&r.x<1800&&r.y>925&&r.y<1034)next++;
        }
        return result==1&&next==1;
    }
    static int memberXP(DailyPage p){
        int n=0,amount=0;
        for(Inspection.Line r:p.rows){
            if(r.score<.89||r.x<662||r.x>832||r.y<135||r.y>948||!r.text.matches("[+＋][0-9]{1,5}"))continue;
            int value=Integer.parseInt(r.text.substring(1));
            if(value!=amount&&n>0)return 0;
            amount=value;n++;
        }
        return n>=1&&n<=6?amount:0;
    }
    static final class Result {
        int collected,underway,earliest=Integer.MAX_VALUE;
        final List<String> reports=new ArrayList<>();
        String message(){return collected>0?"已收并续派 "+collected+" 队（"+String.join("、",reports)+"）":underway==0?"未发现可收的远征":"远征尚未到港";}
    }
    static int countdown(DailyPage p,int i){
        int y=166+i*214,seconds=-1;
        for(Inspection.Line row:p.rows){
            if(row.score<.89||row.x<1524||row.x>1678||Math.abs(row.y-y)>35)continue;
            if(!row.text.matches("[0-9]{2}:[0-5][0-9]:[0-5][0-9]"))continue;
            if(seconds>=0)return -1;
            String[] t=row.text.split(":");
            seconds=Integer.parseInt(t[0])*3600+Integer.parseInt(t[1])*60+Integer.parseInt(t[2]);
        }
        return seconds;
    }
    private Inspection inspector;
    private Vision.Device device;
    private DailyPage fresh()throws Exception{return new DailyPage(inspector.sync());}
    private void tap(DailyPage p,int x,int y,int delay){
        int u=Math.round(x*p.page.optInt("width")/1920f),v=Math.round(y*p.page.optInt("height")/1080f);
        if(!device.live()||!device.move(u,v,u,v,0))throw new IllegalStateException("远征页面已离开");
        android.os.SystemClock.sleep(delay);
    }
    private int matched(DailyPage p){
        int n=0;
        for(int c=1;c<routes.length;c++)for(int i=0;i<4;i++)
            if(routes[c][i]!=null&&p.at(routes[c][i],512,170+i*214))n++;
        return n;
    }
    private DailyPage confirmed(int c)throws Exception{
        DailyPage p=fresh();
        int actual=chapter(p);
        if(actual<1||c>0&&c!=actual){
            android.util.Log.i("LadyLexStatus","voyage chapter="+actual+" list="+list(p)+" dispatch="+p.count("派遣舰队")+
                " titles="+matched(p)+" tabs="+p.count("出征")+p.count("演习")+p.count("远征")+p.count("战役")+p.count("决战")+" safe="+p.safe());
            throw new IllegalStateException("远征章节未能核对，未继续点击");
        }
        return p;
    }
    static int panelX(int width){return Math.round(width*.45f);}
    static int nextLabel(DailyPage p,int current,int target){
        if(current<1||current>10||target<1||target>10)return -1;
        for(int n=target;n!=current;n+=Integer.compare(current,n))
            if(label(p,n)>=0)return n;
        return -1;
    }
    private DailyPage open(int target)throws Exception{
        // A jump to another arrival recentres the chapter strip. Keep the
        // stop control visible in the empty gap between titles and timers.
        device.clearChapterLabels(true);
        try{
            if(!RunSafety.waitFor(device::live,410))throw new IllegalStateException("查看远征已中断");
            return selectChapter(target);
        }finally{device.clearChapterLabels(false);}
    }
    private DailyPage selectChapter(int target)throws Exception{
        for(int n=0;n<7;n++){
            DailyPage p=confirmed(0);
            int c=chapter(p);
            if(c==target)return p;
            int next=nextLabel(p,c,target);
            if(next<0){
                android.util.Log.i("LadyLexStatus","voyage label missing chapter="+c+" target="+target);
                return null;
            }
            int y=label(p,next);
            DailyPage twice=confirmed(c);
            if(y<130||y>933||nextLabel(twice,c,target)!=next||Math.abs(label(twice,next)-y)>5)
                throw new IllegalStateException("远征章节位置不稳定");
            tap(twice,212,y,1150);
            if(chapter(confirmed(0))!=next){
                // Delayed animation is a read-only recheck, never a second gesture.
                if(!RunSafety.waitFor(device::live,520)||chapter(confirmed(0))!=next)return null;
            }
        }
        return null;
    }
    private boolean resumed;
    private int xpRead;
    boolean resumeAtStart(JSONObject page,Vision v,Inspection inspector,Vision.Device device)throws Exception{
        if(resumed)return false;
        DailyPage p=new DailyPage(page);
        if(!summary(p)&&!continuation(p))return false;
        this.inspector=inspector;this.device=device;
        inspector.bind(v,device);
        resumed=true;
        device.stage("核对远征回报");
        continueReceived(p);
        DailyPage result=confirmed(0);
        confirmed(chapter(result));
        return true;
    }
    private void continueReceived(DailyPage p)throws Exception{
        if(summary(p)){
            DailyPage second=fresh();
            if(!summary(second))throw new IllegalStateException("远征回报页已变化，未继续");
            int xp=memberXP(p);
            xpRead=xp>0&&xp==memberXP(second)?xp:0;
            device.stage(xpRead>0?"成员经验 +"+xpRead:"已核对远征回报");
            tap(second,1732,1001,1850);
            p=fresh();
        }
        if(!continuation(p)||!continuation(fresh()))
            throw new IllegalStateException("未确认原队续派，已停止");
        device.stage("原队续派");
        tap(p,705,656,2000);
    }
    boolean autoJump(DailyPage first,DailyPage second,int original){
        int next=chapter(first);
        if(next<=0||original<=0||original>=routes.length||next==original||next!=chapter(second))return false;
        for(int i=0;i<4;i++)if(routes[next][i]!=null&&reward(first,next,i)&&reward(second,next,i))return true;
        return false;
    }
    boolean relaunched(DailyPage first,DailyPage second,int c,int i){
        if(c<1||c>=routes.length||i<0||i>=4||routes[c][i]==null||
            !departed(first,c,i)||!departed(second,c,i))return false;
        return countdown(second,i)<=countdown(first,i);
    }
    private DailyPage receive(int c,int i)throws Exception{
        DailyPage again=confirmed(c);
        if(!reward(again,c,i))throw new IllegalStateException("到港状态变动，未收取");
        device.stage("收取 "+c+"-"+(i+1));
        tap(again,1732,290+i*214,2200);
        DailyPage p=fresh();
        if(!summary(p))throw new IllegalStateException("远征已点收取，回报页待核对");
        continueReceived(p);
        DailyPage result=confirmed(0);
        if(chapter(result)!=c){
            // The game may select another chapter with an arrival after renewal.
            // Only navigate back to the original route. Never repeat the dispatch.
            if(!autoJump(result,confirmed(0),c))throw new IllegalStateException("续派后章节变化，未重复派遣");
            device.stage("回查 "+c+"-"+(i+1));
            result=open(c);
        }
        if(result==null)throw new IllegalStateException("续派后未定位原章节，未重复派遣");
        DailyPage later=confirmed(c);
        if(!relaunched(result,later,c,i)){
            android.util.Log.i("LadyLexStatus","voyage verify "+c+"-"+(i+1)+" active="+departed(result,c,i)+"/"+
                departed(later,c,i)+" countdown="+countdown(result,i)+"/"+countdown(later,i));
            throw new IllegalStateException("原路线倒计时未确认，未重复派遣");
        }
        android.util.Log.i("LadyLexStatus","voyage confirmed "+c+"-"+(i+1));
        return result;
    }
    private Result round()throws Exception{
        Result r=new Result();
        DailyPage p=confirmed(0);
        for(int c=1;c<routes.length&&r.collected+r.underway<4;c++){
            device.stage("查看远征 "+c);
            p=open(c);
            if(p==null)break;
            for(int i=0;i<4&&r.collected+r.underway<4;i++){
                if(routes[c][i]==null)continue;
                if(reward(p,c,i)){
                    p=receive(c,i);r.collected++;
                    r.reports.add(c+"-"+(i+1)+(xpRead>0?" 经验 +"+xpRead:""));
                }else if(departed(p,c,i)){
                    android.util.Log.i("LadyLexStatus","voyage underway "+c+"-"+(i+1));
                    int t=countdown(p,i);
                    if(t>0)r.earliest=Math.min(r.earliest,t);
                    r.underway++;
                }
            }
        }
        return r;
    }
    Result run(Inspection inspector,Vision.Device device,int minutes)throws Exception{
        this.inspector=inspector;this.device=device;
        long deadline=android.os.SystemClock.elapsedRealtime()+minutes*60000L;
        device.stage("核对远征");
        inspector.atHome();inspector.step("sail");
        DailyPage p=fresh();
        if(inspector.action("battle",p.page)==null||!p.at("远征",793,22)||
                inspector.action("battle",fresh().page)==null)throw new IllegalStateException("未确认出征导航");
        tap(p,838,46,2040);
        Result result;
        do{
            result=round();
            long now=android.os.SystemClock.elapsedRealtime();
            if(minutes==0||result.collected>0||result.earliest==Integer.MAX_VALUE||now>=deadline)break;
            long until=Math.min(now+(result.earliest+2L)*1000,deadline);
            while(device.live()&&android.os.SystemClock.elapsedRealtime()<until){
                long wait=until-android.os.SystemClock.elapsedRealtime();
                device.stage("等远征 "+((wait+59999)/60000)+"分");
                if(!RunSafety.waitFor(device::live,Math.max(1,Math.min(10000,wait))))break;
            }
            if(!device.live()||android.os.SystemClock.elapsedRealtime()>=deadline)break;
        }while(true);
        DailyPage last=confirmed(0);
        confirmed(chapter(last));
        tap(last,61,56,1980);inspector.atHome();
        return result;
    }
    static boolean continuation(DailyPage p){
        if(!p.safe()||p.has("确定|需要|警告|修理工具|快修|^中止|补给")||
            p.count("继续远征")!=1||p.count("取消")!=1||p.count("确认")!=1||
            p.only("确认",610,600,819,712)==null)return false;
        int found=0;
        for(Inspection.Line r:p.rows)if(r.text.contains("停止")&&
                !(r.text.equals("停止")&&r.x<175&&r.y>523&&r.y<670))return false;
        for(Inspection.Line r:p.rows)if(r.text.contains("是否")){
            if(!r.text.matches("是否使用该编队继续远征[？?。]?")||r.score<.89)return false;
            found++;
        }
        return found==1;
    }
}
