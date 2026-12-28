package io.ladylex.assistant;

import android.content.SharedPreferences;
import android.os.SystemClock;
import java.util.*;
import org.json.*;

/** A sortie is a single-use transaction. A lost gesture acknowledgment never repeats that gesture. */
final class SeaBattle {
    static boolean healthy(int[] current,int[] full){
        if(current==null||current.length!=6||full==null||full.length!=6)return false;
        for(int i=0;i<6;i++)if(full[i]<1||full[i]>300||current[i]>full[i]||current[i]*2<=full[i])return false;
        return true;
    }
    static boolean may(String state,String screen){
        switch(state){
        case "sailing": return screen.equals("scout")||screen.equals("branch");
        case "branch": return screen.equals("scout");
        case "scout": return screen.equals("formation");
        case "fight": return screen.equals("night")||screen.equals("report");
        case "night": return screen.equals("report");
        case "report": return screen.equals("exp");
        case "exp": return screen.equals("drop")||screen.equals("choice")||screen.equals("port");
        case "drop": return screen.equals("choice")||screen.equals("port");
        case "return": return screen.equals("port");
        default:return false;
        }
    }
    private final SharedPreferences memory;
    private final Passage plan;
    private final Vision.Device device;
    private final Inspection inspector;
    private String state="";
    private int count;
    private long started;
    private int[] max=new int[6];
    SeaBattle(SharedPreferences db,Passage p,Vision.Device d,Inspection nav){
        memory=db;plan=p;device=d;inspector=nav;
    }
    void arm(JSONObject verified)throws Exception{
        if(memory.contains("state")||!plan.checkTeam(verified).isEmpty())throw new IllegalStateException("上次出征尚未核对，未再次出发");
        JSONArray ships=verified.getJSONArray("ships");
        for(int n=0;n<6;n++){
            String hp=ships.getJSONObject(n).getString("hp").replace('／','/');
            max[n]=Integer.parseInt(hp.substring(hp.indexOf('/')+1));
        }
        if(!healthy(max,max))throw new IllegalStateException("缺少完整耐久记录");
        count=0;started=System.currentTimeMillis();
        save("sailing");
    }
    private void save(String next)throws Exception{
        if(!memory.edit().putString("code",plan.code).putInt("fleet",plan.fleet).putString("roster",plan.roster.toString())
            .putLong("start",started).putInt("count",count).putString("max",new JSONArray(max).toString())
            .putString("state",next).commit())throw new IllegalStateException("未能安全保存出征进度，已停");
        state=next;
    }
    boolean load()throws Exception{
        if(!memory.contains("state"))return false;
        state=memory.getString("state","");
        if(!plan.code.equals(memory.getString("code",""))||plan.fleet!=memory.getInt("fleet",0)||
           !plan.roster.toString().equals(memory.getString("roster","")))throw new IllegalStateException("请先核对上次出征的海域及编队");
        started=memory.getLong("start",0);
        count=memory.getInt("count",-1);
        JSONArray a=new JSONArray(memory.getString("max","[]"));
        for(int n=0;n<6;n++)max[n]=a.getInt(n);
        if(!healthy(max,max)||count<0||count>6||a.length()!=6)throw new IllegalStateException("出征记录不完整");
        return true;
    }
    private void guarded(DailyPage p,String after,int x,int y,int delay)throws Exception{
        if(!device.live())throw new IllegalStateException("中止推图");
        save(after);
        int u=Math.round(x*p.page.getInt("width")/1920f),v=Math.round(y*p.page.getInt("height")/1080f);
        if(!device.live()||!device.move(u,v,u,v,0)||!RunSafety.waitFor(device::live,delay))
            throw new IllegalStateException("前台有变化，未重复战斗操作");
    }
    static boolean encounter(DailyPage p,String code){
        boolean title=false;
        for(Inspection.Line r:p.rows)if(r.score>=.82&&(Chart.title(code,r.text)||Chart.normalize(r.text).equals(code)))title=true;
        return title&&p.plain()&&p.has(Chart.label(code))&&p.has("敌方")&&p.count("撤退")==1&&p.count("开始战斗")==1&&
          p.only("开始战斗",1530,896,1860,1056)!=null&&
          !p.has("大破|中破|损管|支付|夜战|严重|受损|危险|重伤|战斗结果|出征准备|演习|是否|使用道具|船坞已满|仓库已满");
    }
    private static boolean decision(DailyPage p){
        return p.plain()&&p.count("舰队补给")==1&&p.count("回港")==1&&p.count("前进")==1&&
           p.only("回港",1127,609,1423,786)!=null&&p.has("弹药")&&p.has("燃料")&&
           !p.has("损管|使用|修复|消耗|购买|沉没|触发|确定|确认|是否|重置|重试");
    }
    private static boolean danger(DailyPage p){
        return p.has("大破|中破|重伤|严重|危险|撤离|无法作战|休整");
    }
    private boolean ownTitle(DailyPage p){
        String name="第"+"零一二三四".charAt(plan.fleet)+"舰队";
        for(Inspection.Line r:p.rows)if(r.score>.82&&r.text.equals(name)&&r.x<610)return true;
        return false;
    }
    private boolean atPort(DailyPage p)throws Exception{
        if(Chart.parse(p)!=null)return true;
        return inspector.action("resources",p.page)!=null&&inspector.action("quests",p.page)!=null;
    }
    private void waitFor(int ms){
        if(!RunSafety.waitFor(device::live,ms))throw new IllegalStateException("游戏离开前台，停止推图");
    }
    String run()throws Exception{
        device.stage("核对出征");
        String last="";
        long end=SystemClock.elapsedRealtime()+30000;
        int uncertain=0;
        int priorY=0;
        while(device.live()&&SystemClock.elapsedRealtime()<end){
            DailyPage p=new DailyPage(inspector.sync());
            if(atPort(p)){
                if(!last.equals("port")){last="port";waitFor(440);continue;}
                if(!memory.edit().clear().commit())throw new IllegalStateException("母港已确认，记录未能更新");
                return plan.code+"本次已结束，核对通关标记";
            }
            if(System.currentTimeMillis()<started||System.currentTimeMillis()-started>45*60000L)
                throw new IllegalStateException("战斗已超过核验时限，停止出击");
            int y=Arena.formation(p,"单纵阵");
            int result=Arena.outcome(p);
            String screen=encounter(p,plan.code)?"scout":y>0?"formation":
                Arena.decline(p)?"night":result==1?"report":result==2?"exp":decision(p)?"choice":"";
            if(!screen.isEmpty()){
                if(!may(state,screen))throw new IllegalStateException("同一步骤未确认完成，没有再次点击");
                if((result>0||y>0)&&!ownTitle(p))throw new IllegalStateException("战斗编队不明，停止核对");
                if(last.equals(screen)&&(y<=0||Math.abs(priorY-y)<=6)){
                    if(screen.equals("scout")){
                        device.stage("核对敌方");
                        guarded(p,"scout",1694,995,1450);
                    }else if(screen.equals("formation")){
                        device.stage("选择单纵阵");
                        count++;guarded(p,"fight",1740,y+24,2400);
                    }else if(screen.equals("night")){
                        device.stage("不追击");
                        guarded(p,"night",1240,681,2120);
                    }else if(result>0){
                        device.stage(result==1?"战斗结算":"核对经验");
                        guarded(p,screen,1732,980,2100);
                    }else if(screen.equals("choice")){
                        if(!danger(p))throw new IllegalStateException("前进前须核对六艘耐久，已停");
                        device.stage("受损回港");
                        guarded(p,"return",1240,690,2530);
                    }else throw new IllegalStateException("未知战斗状态");
                    last="";priorY=0;uncertain=0;
                    end=SystemClock.elapsedRealtime()+((state.equals("fight")||state.equals("night"))?150000:34000);
                    continue;
                }
                last=screen;priorY=y;waitFor(420);continue;
            }
            if(!p.safe()||p.has("确定|确认|是否|弹窗|重连|警告|使用道具|大破进击|损害管制|购买|付费"))break;
            if((p.has("选择阵型|战斗结果|点击继续|开始战斗|前进|回港|夜战|追击")||!state.matches("fight|night"))&&++uncertain>5)break;
            last="";waitFor(1070);
        }
        throw new IllegalStateException("战斗画面未确认，未继续操作");
    }
}
