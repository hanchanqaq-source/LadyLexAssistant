package io.ladylex.assistant;

import android.content.SharedPreferences;
import android.graphics.Bitmap;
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
        case "exp": return screen.equals("drop")||screen.equals("choice")||screen.equals("port")||screen.equals("forced");
        case "drop": return screen.equals("choice")||screen.equals("port")||screen.equals("forced");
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
    private boolean returnOnly,resumedReturn;
    // Reopening an unfinished trip grants one check of the same single-purpose
    // port dialog. No replay in this session, even if Android cancels a gesture.
    static boolean finishReturn(String saved,int why,int fights,boolean resumed,String page){
        return resumed&&saved.equals("return")&&why==6&&fights==5&&page.equals("forced");
    }
    private int reason;
    private boolean antisub;
    static String tripLog(int fights,int why){
        String detail;
        switch(why){
        case 1: detail="检测到受损，回港";break;
        case 2: detail="油弹未核实，回港";break;
        case 3: detail="耐久未核实，回港";break;
        case 4: detail="中断后保守回港";break;
        case 5: detail="战报未完整确认，回港";break;
        case 6: detail="燃料耗尽，已回港";break;
        default: detail="";
        }
        return (fights>0?" · 战斗 "+fights+" 场":"")+(detail.isEmpty()?"":" · "+detail);
    }
    String tripLog(){return tripLog(count,state.equals("return")?reason:0);}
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
            .putBoolean("antisub","scout".equals(next)&&antisub)
            .putInt("returnReason",reason).putString("state",next).commit())throw new IllegalStateException("未能安全保存出征进度，已停");
        state=next;
    }
    boolean load()throws Exception{
        if(!memory.contains("state"))return false;
        state=memory.getString("state","");
        returnOnly=state.matches("fight|night|report|exp|drop|return");
        if(returnOnly)reason=state.equals("return")?memory.getInt("returnReason",4):4;
        resumedReturn=state.equals("return")&&reason==6;
        antisub=state.equals("scout")&&memory.getBoolean("antisub",false);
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
    static boolean seesSub(DailyPage p,String code){
        if(!encounter(p,code))return false;
        for(Inspection.Line r:p.rows)if(r.score>=.9&&r.text.matches("潜艇|炮潜")&&
           (Math.abs(r.x-74)<55||Math.abs(r.x-642)<55)&&r.y>=274&&r.y<797)return true;
        return false;
    }
    private boolean escort()throws Exception{
        for(int n=0;n<6;n++)if(plan.roster.getJSONObject(n).getString("type").matches("驱逐|轻巡|轻母"))return true;
        return false;
    }
    static boolean encounter(DailyPage p,String code){
        boolean title=false,enemy=false;
        int ships=0;
        for(Inspection.Line r:p.rows){
            if(r.score<.82)continue;
            if(r.x>670&&r.x<1150&&r.y<110&&Chart.title(code,Chart.normalize(r.text).replace('|','/')))title=true;
            if(r.x<325&&r.y<155&&r.text.startsWith("敌方"))enemy=true;
            if((Math.abs(r.x-74)<55||Math.abs(r.x-642)<55)&&r.y>=274&&r.y<797&&
                    r.text.matches("驱逐|轻巡|战巡|重巡|战列|航母|轻母|潜艇|补给|雷巡|航战|航巡|装母|重炮"))ships++;
        }
        return title&&enemy&&ships>=3&&p.plain()&&p.count("撤退")==1&&p.count("开始战斗")==1&&
          p.only("撤退",1260,897,1498,1056)!=null&&
          p.only("开始战斗",1530,896,1860,1056)!=null&&
          !p.has("大破|中破|损管|支付|夜战|严重|受损|危险|重伤|战斗结果|出征准备|演习|是否|使用道具|船坞已满|仓库已满");
    }
    // The diagonally printed stars include grey outlines. They identify the page, never rarity.
    private static int samples(Bitmap b,int x,int y,int mode){
        int hits=0;
        for(int i=-8;i<8;i+=2)for(int j=-8;j<8;j+=2){
            int rgb=b.getPixel(Math.round((x+i)*b.getWidth()/1920f),Math.round((y+j)*b.getHeight()/1080f));
            int red=rgb>>16&255,green=rgb>>8&255,blue=rgb&255;
            if(mode==0?red>182&&green>138&&red>blue+62:mode==1?
                blue>red+80&&blue>green+28&&blue>125:blue>red+10&&blue<132&&red<75&&green<81)hits++;
        }
        return hits;
    }
    static boolean rewardShape(Bitmap b){
        if(b==null||b.getHeight()<640||Math.abs((double)b.getWidth()/b.getHeight()-16.0/9)>.018)return false;
        return samples(b,1516,332,0)>31&&samples(b,1573,307,0)>31&&samples(b,1642,59,2)>55&&
            samples(b,507,1020,1)>39&&samples(b,1461,1024,1)>39;
    }
    static String arrival(DailyPage p){return arrival(p,false);}
    static String arrival(DailyPage p,boolean shape){
        if(!p.plain()||p.rows.size()>13||p.has("装备|分解|拆解|使用|警告|强制|获得道具|出征准备|是否|稀有度|返回|战斗结果|回港|前进|跳过|建造|获得资源|船坞已满"))return null;
        String hull=null,kind=null;
        boolean stars=false,dialogue=false;
        for(Inspection.Line r:p.rows){
            if(r.x>=1510&&r.y<118)return null;
            if(r.score<.65)continue;
            if(r.x>=1450&&r.x<1750&&r.y>94&&r.y<284&&r.text.matches("[★☆*]{2,7}"))stars=true;
            else if(r.x>1420&&r.x<1730&&r.y>=134&&r.y<338&&r.score>=.84&&
                r.text.matches("驱逐舰|轻型巡洋舰|重型巡洋舰|战列巡洋舰|巡洋战舰|战列舰|轻型航母|轻型航空母舰|航空母舰|潜艇|重炮潜艇|重炮舰|补给舰|航空战列舰|重巡洋舰|轻巡洋舰")){
                if(kind!=null)return null;
                kind=r.text;
            }else if(r.x>1050&&r.x<1510&&r.y>132&&r.y<391&&r.text.matches("[\\p{L}0-9·.（）()-]{1,18}")){
                if(hull!=null)return null;
                hull=r.text;
            }else if(r.x>=325&&r.x<645&&r.y>793&&r.y<1000&&r.text.length()>=6&&r.score>=.84)dialogue=true;
        }
        return (stars||shape)&&dialogue&&kind!=null&&(hull!=null||shape)?kind+"/"+(shape?"badge":hull):null;
    }
    static boolean exhausted(DailyPage p,int fights){
        return dryMatch(p,fights,0);
    }
    private static int dryLabels(DailyPage p){
        return (p.only("舰队中有舰船燃料耗尽",859,343,1010,440)!=null?1:0)|
            (p.only("舰队无法继续前进",1107,478,1265,561)!=null?2:0)|
            (p.only("回港",1308,601,1418,685)!=null?4:0);
    }
    static boolean dryMatch(DailyPage p,int fights,int local){
        // The normal chart and fleet title disappear on this single-button page.
        return fights==5&&p.plain()&&p.rows.size()<=7&&p.count("回港")<=1&&p.count("前进")==0&&
            !p.has("补给|继续战斗|损管|道具|是否|使用|撤退|追击|回母港|选择|修理|出击|战斗结果|点击继续")&&
            dryLabels(p)!=0&&(dryLabels(p)|local)==7;
    }
    private boolean forced(DailyPage p,Bitmap b,boolean log)throws Exception{
        if(count!=5||(!state.matches("exp|drop")&&!resumedReturn)||!p.plain()||p.rows.size()>7)return false;
        int mask=dryLabels(p),extra=0;
        if(mask!=0&&mask!=7){
            Vision reader=inspector.reportReader();
            if((mask&1)==0&&"舰队中有舰船燃料耗尽".equals(reader.strip(b,920,391,1876,499,.91)))extra|=1;
            if((mask&2)==0&&"舰队无法继续前进".equals(reader.strip(b,1195,508,1606,576,.91)))extra|=2;
            if((mask&4)==0&&"回港".equals(reader.strip(b,1353,629,1460,691,.94)))extra|=4;
        }
        if(log)android.util.Log.i("LadyLexStatus","sea return labels="+mask+"/"+extra+" lines="+p.rows.size());
        return dryMatch(p,count,extra);
    }
    static boolean decision(DailyPage p,String code){
        int title=0,label=0;
        for(Inspection.Line r:p.rows)if(r.score>.84){
            if(r.x>670&&r.x<1150&&r.y<110&&Chart.title(code,Chart.normalize(r.text).replace('|','/')))title++;
            if(r.x>486&&r.x<798&&r.y>368&&r.y<502&&r.text.matches("舰队补给[:：]?"))label++;
        }
        return title==1&&label==1&&p.plain()&&p.count("回港")==1&&p.count("前进")==1&&
           p.only("回港",1130,630,1376,758)!=null&&p.only("前进",548,630,744,758)!=null&&
           p.at("弹药",736,516)&&p.at("燃料",740,579)&&
           !p.has("损管|使用|修复|消耗|购买|沉没|触发|确定|确认|是否|重置|重试");
    }
    private static boolean danger(DailyPage p){
        return p.has("大破|中破|重伤|严重|危险|撤离|无法作战|休整");
    }
    static boolean flagship(DailyPage p,String code,String name){
        int title=0,names=0;
        for(Inspection.Line r:p.rows){
            if(r.score<.84)continue;
            if(r.x>670&&r.x<1150&&r.y<110&&Chart.title(code,Chart.normalize(r.text).replace('|','/')))title++;
            if(r.x>78&&r.x<379&&r.y>503&&r.y<587&&Passage.normalize(name).equals(Passage.normalize(r.text)))names++;
        }
        return title==1&&names==1&&p.count("选择阵型")==1;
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
        inspector.sync();
        device.liftPanel(true);
        try{return travel();}finally{device.liftPanel(false);}
    }
    private String travel()throws Exception{
        android.util.Log.i("LadyLexStatus","sea state="+state+" battles="+count);
        String last="",previousDrop=null;
        long end=SystemClock.elapsedRealtime()+30000;
        int uncertain=0;
        int priorY=0,lastMask=0,firstMask=0,finalMask=0;
        boolean earlierPermit=false,priorSub=false;
        // Authorization to advance belongs only to this uninterrupted fight, never a resumed dialog.
        while(device.live()&&SystemClock.elapsedRealtime()<end){
            DailyPage p;
            int mask=0,result;
            boolean badge,green,dry;
            Bitmap b=device.frame();
            try{
                p=new DailyPage(inspector.readFrame(b));
                dry=forced(p,b,uncertain==1);
                result=Arena.outcome(p);
                if(p.has("战斗结果")&&danger(p)){returnOnly=true;reason=1;}
                if(result==0&&state.matches("fight|night")&&BattleReport.summary(p,plan)){
                    result=1;
                    if(!BattleReport.victory(p,plan)){
                        returnOnly=true;
                        if(reason==0)reason=5;
                    }
                }
                if(result==1&&p.has("失败|败北")){returnOnly=true;if(reason==0)reason=5;}
                green=result==1&&BattleReport.allBands(b);
                if(result==1)mask=BattleReport.read(p,b,plan,inspector.reportReader());
                badge=state.equals("exp")&&p.plain()&&p.rows.size()<=13&&rewardShape(b);
            }finally{b.recycle();}
            if(atPort(p)){
                if(!last.equals("port")){last="port";waitFor(440);continue;}
                if(!memory.edit().clear().commit())throw new IllegalStateException("母港已确认，记录未能更新");
                return plan.code+"本次已结束，核对通关标记";
            }
            if(System.currentTimeMillis()<started||System.currentTimeMillis()-started>45*60000L)
                throw new IllegalStateException("战斗已超过核验时限，停止出击");
            String formation=antisub?"单横阵":"单纵阵";
            int y=Arena.formation(p,formation);
            boolean permit=!returnOnly&&BattleReport.permit(p,plan.code,count,firstMask,finalMask);
            String drop=badge?arrival(p,true):null;
            if(uncertain==1&&state.equals("exp"))android.util.Log.i("LadyLexStatus","sea reward shape="+badge+
                " group="+p.has("舰|潜艇")+" symbol="+p.has("★")+" lines="+p.rows.size());
            String screen=dry?"forced":drop!=null?"drop":encounter(p,plan.code)?"scout":y>0?"formation":
                Arena.decline(p)?"night":result==1?"report":result==2?"exp":decision(p,plan.code)?"choice":"";
            if(!screen.isEmpty()){
                if(!may(state,screen)&&!finishReturn(state,reason,count,resumedReturn,screen))throw new IllegalStateException("同一步骤未确认完成，没有再次点击");
                if(result>0&&!ownTitle(p))throw new IllegalStateException("战斗编队不明，停止核对");
                if(y>0&&!flagship(p,plan.code,plan.roster.getJSONObject(0).getString("name"))){
                    if(++uncertain>5)throw new IllegalStateException("未核对到本海域与旗舰，未选阵");
                    last="";waitFor(570);continue;
                }
                if(result==1&&!last.equals("report")){
                    // Shorten the floating caption so it cannot obscure a member's identity.
                    device.stage("战报");last="report";lastMask=0;waitFor(580);continue;
                }
                if(result==1&&(mask!=lastMask||mask!=63)&&++uncertain<5){
                    lastMask=mask;waitFor(440);continue;
                }
                boolean submarine=screen.equals("scout")&&seesSub(p,plan.code);
                if(last.equals(screen)&&(y<=0||Math.abs(priorY-y)<=6)&&Objects.equals(drop,previousDrop)&&
                   (!screen.equals("scout")||priorSub==submarine)){
                    android.util.Log.i("LadyLexStatus","sea verified="+screen+" battles="+count);
                    if(screen.equals("scout")){
                        antisub=submarine&&escort();
                        device.stage(antisub?"敌方有潜艇":"核对敌方");
                        guarded(p,"scout",1694,995,1450);
                    }else if(screen.equals("formation")){
                        device.stage("选择"+formation);
                        count++;guarded(p,"fight",1740,y+24,2400);
                    }else if(screen.equals("night")){
                        device.stage("不追击");
                        guarded(p,"night",1240,681,2120);
                    }else if(result>0){
                        if(result==1){
                            if(!returnOnly&&green&&mask!=63&&!danger(p))throw new IllegalStateException("战报舰船身份未确认，停在结算页");
                            firstMask=lastMask;finalMask=mask;
                            android.util.Log.i("LadyLexStatus","sea health="+firstMask+"/"+finalMask+" guard="+reason);
                        }
                        device.stage(result==1?"战斗结算":"核对经验");
                        guarded(p,screen,1732,980,2100);
                    }else if(screen.equals("drop")){
                        device.stage("收起舰船展示");
                        guarded(p,"drop",1642,59,2550);
                    }else if(screen.equals("forced")){
                        device.stage("燃料耗尽回港");
                        reason=6;resumedReturn=false;
                        guarded(p,"return",1406,662,2700);
                    }else if(screen.equals("choice")){
                        if(earlierPermit&&permit){
                            device.stage("全队核实前进");
                            firstMask=finalMask=lastMask=0;
                            guarded(p,"sailing",655,699,2970);
                        }else{
                            if(danger(p))reason=1;
                            else if(reason==0)reason=firstMask!=63||finalMask!=63?3:2;
                            device.stage(returnOnly||danger(p)?"保守回港":firstMask!=63||finalMask!=63?"未核实耐久回港":"补给复核回港");
                            guarded(p,"return",1240,690,2530);
                        }
                    }else throw new IllegalStateException("未知战斗状态");
                    last="";priorY=0;uncertain=0;
                    end=SystemClock.elapsedRealtime()+((state.equals("fight")||state.equals("night"))?150000:34000);
                    continue;
                }
                last=screen;priorY=y;previousDrop=drop;priorSub=submarine;earlierPermit=permit;lastMask=mask;waitFor(420);continue;
            }
            if(uncertain==1||!p.safe())android.util.Log.i("LadyLexStatus","sea pending="+state+" controls="+
                p.count("开始战斗")+"/"+p.count("撤退")+"/"+p.count("选择阵型")+"/"+p.count("战斗结果")+
                " result="+p.has("点击继续")+"/"+p.count("MVP")+"/"+p.plain()+"/"+danger(p)+" title="+p.has(Chart.label(plan.code))+" enemy="+p.has("敌方")+" own="+ownTitle(p)+" safe="+p.safe());
            // Let the moving description settle. Still require the full Arena guard before any tap.
            if(state.equals("scout")&&p.count("选择阵型")==1&&p.has("锁定")&&++uncertain<=5){
                last="";waitFor(620);continue;
            }
            if(!p.safe()||p.has("确定|确认|是否|弹窗|重连|警告|使用道具|大破进击|损害管制|购买|付费"))break;
            if((p.has("选择阵型|战斗结果|点击继续|开始战斗|前进|回港|夜战|追击")||!state.matches("fight|night"))&&++uncertain>9)break;
            last="";waitFor(1070);
        }
        throw new IllegalStateException("战斗画面未确认，未继续操作");
    }
}
