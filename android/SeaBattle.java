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
        case "detour": return screen.equals("scout")||screen.equals("formation");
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
    private final RouteTrace trace;
    private final Vision.Device device;
    private final Inspection inspector;
    private String state="";
    private int count,attempts;
    private String previousEnemy="";
    static boolean depleted(int battles,int attempts){
        return battles>=0&&battles<=5&&attempts>=0&&attempts<=3&&battles*20+attempts*10>=100;
    }
    private boolean returnOnly,resumedReturn;
    // Reopening an unfinished trip grants one check of the same single-purpose
    // port dialog. No replay in this session, even if Android cancels a gesture.
    static boolean finishReturn(String saved,int why,boolean dry,boolean resumed,String page){
        return resumed&&saved.equals("return")&&why==6&&dry&&page.equals("forced");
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
    String tripLog(){return tripLog(count,state.equals("return")?reason:0)+(attempts>0?" · 尝试迂回 "+attempts+" 次":"")+trace.note(count);}
    private long started;
    private int[] max=new int[6];
    SeaBattle(SharedPreferences db,Passage p,Vision.Device d,Inspection nav){
        memory=db;plan=p;device=d;inspector=nav;trace=new RouteTrace(p.code);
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
            .putBoolean("antisub",next.matches("scout|detour")&&antisub)
            .putString("routeHint",trace.save())
            .putInt("attempts",attempts).putString("previousEnemy",next.equals("detour")?previousEnemy:"")
            .putInt("returnReason",reason).putString("state",next).commit())throw new IllegalStateException("未能安全保存出征进度，已停");
        state=next;
    }
    boolean load()throws Exception{
        if(!memory.contains("state"))return false;
        state=memory.getString("state","");
        returnOnly=state.matches("fight|night|report|exp|drop|return");
        if(returnOnly)reason=state.equals("return")?memory.getInt("returnReason",4):4;
        resumedReturn=state.equals("return")&&reason==6;
        antisub=state.matches("scout|detour")&&memory.getBoolean("antisub",false);
        attempts=memory.getInt("attempts",0);
        previousEnemy=memory.getString("previousEnemy","");
        trace.restore(memory.getString("routeHint",""));
        if(attempts<0||attempts>detourLimit(plan.code)||
           state.equals("detour")&&(attempts==0||!previousEnemy.matches("[A-Z_]{6}")))
            throw new IllegalStateException("迂回记录不完整，未重新操作");
        if(!plan.code.equals(memory.getString("code",""))||plan.fleet!=memory.getInt("fleet",0)||
           !plan.roster.toString().equals(memory.getString("roster","")))throw new IllegalStateException("请先核对上次出征的海域及编队");
        started=memory.getLong("start",0);
        count=memory.getInt("count",-1);
        JSONArray a=new JSONArray(memory.getString("max","[]"));
        for(int n=0;n<6;n++)max[n]=a.getInt(n);
        if(!healthy(max,max)||count<0||count>5||a.length()!=6)throw new IllegalStateException("出征记录不完整");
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
    private static final List<String> KINDS=Arrays.asList("驱逐","轻巡","战巡","重巡","战列","航母","轻母","潜艇","炮潜","补给","雷巡","航战","航巡","装母","重炮");
    static int detourLimit(String code){return "2-5".equals(code)?3:("2-6".equals(code)||"7-5".equals(code))?1:0;}
    private static String enemyTypes(DailyPage p){return enemyTypes(p,false);}
    private static String enemyTypes(DailyPage p,boolean forTrace){
        char[] types="______".toCharArray();
        for(Inspection.Line r:p.rows){
            if(r.score<.9||r.y<274||r.y>=797)continue;
            int col=Math.abs(r.x-74)<55?0:Math.abs(r.x-642)<55?1:-1;
            int kind=forTrace&&r.text.equals("导驱")?15:KINDS.indexOf(r.text);
            if(col<0||kind<0)continue;
            int i=Math.min(2,(int)((r.y-262)/178))*2+col;
            if(types[i]!='_')return "";
            types[i]=(char)('A'+kind);
        }
        String mark=new String(types);
        return mark.replace("_","").length()>=3?mark:"";
    }
    static boolean changedEnemy(String prior,String now){
        if(prior.length()!=6||now.length()!=6)return false;
        for(int i=0;i<6;i++)
            if(prior.charAt(i)!='_'&&now.charAt(i)!='_'&&prior.charAt(i)!=now.charAt(i))return true;
        return false;
    }
    // In the 2-5 centre route only, corroborate partial class rows using the
    // moving fleet icon. A plain red node, the route line or a timer is not enough.
    private static boolean marker(Bitmap b,int x,int y){
        int red=0,gold=0;
        for(int u=x-77;u<=x+76;u+=2)for(int v=y-37;v<=y-7;v+=2){
            int color=b.getPixel(u*b.getWidth()/1920,v*b.getHeight()/1080);
            int r=color>>16&255,g=color>>8&255,blue=color&255;
            if(r>48&&4*r>7*blue&&20*r>37*g)red++;
            if(r>65&&g>30&&5*r>9*blue&&2*r>3*g)gold++;
        }
        return red>=395&&gold>=104;
    }
    static char node25(Bitmap b){
        boolean h=marker(b,930,661),k=marker(b,1215,570);
        if(h==k)return '?';
        return h?'H':'K';
    }
    private static boolean contactFits(String seen,String... valid){
        if(!seen.matches("[A-O_]{6}")||seen.replace("_","").length()<4)return false;
        for(String pattern:valid){
            int i=0;
            while(i<6&&(seen.charAt(i)=='_'||seen.charAt(i)==pattern.charAt(i)))i++;
            if(i==6)return true;
        }
        return false;
    }
    static boolean moved25(String code,int battles,int turns,String prior,String now,char node){
        if(!"2-5".equals(code)||battles!=2||prior==null||now==null||now.replace("_","").length()<5)return false;
        // Types are the indices in KINDS. The first two fights precede D.
        if(turns==1&&node=='H')return contactFits(prior,"EEEBBA","EECDBA","EEDBBA")&&
            contactFits(now,"EECBBA","ECGBAA","EEGDBA");
        if(turns==2&&node=='K')return contactFits(prior,"EECBBA","ECGBAA","EEGDBA")&&
            contactFits(now,"EEEBBA","EEEDBA","EFFBBA");
        return false;
    }
    static DailyPage.Candidate detour(DailyPage p,String code,int battles,int turns){
        if(battles<0||battles>=5||turns<0||turns>=detourLimit(code)||depleted(battles,turns+1)||
           !encounter(p,code)||p.has("次数不足|失败|无法迂回|不可迂回|放弃|消耗品|触发|重试"))return null;
        Inspection.Line label=null;
        for(Inspection.Line r:p.rows)if(r.text.matches(".*战术[迂迁]回.*")){
            if(label!=null||!r.text.matches("战术[迂迁]回")||r.score<.88||r.x<685||r.x>1104||r.y<918||r.y>1020)
                return null;
            label=r;
        }
        if(label==null)return null;
        String key=enemyTypes(p);
        if(key.isEmpty())return null;
        if("2-6".equals(code)&&(battles==0||battles>3||!contactFits(key,"CEDDBA","CEBBAA","CEGGGA")))return null;
        if("7-5".equals(code)&&(battles<1||battles>4||!contactFits(key,"EEEEFE","FEEDBA","EEEEHH")))return null;
        return new DailyPage.Candidate(key,(int)Math.round(label.x)+53,(int)Math.round(label.y)+21);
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
        return dryMatch(p,depleted(fights,0),0);
    }
    private static int dryLabels(DailyPage p){
        return (p.only("舰队中有舰船燃料耗尽",859,343,1010,440)!=null?1:0)|
            (p.only("舰队无法继续前进",1107,478,1265,561)!=null?2:0)|
            (p.only("回港",1308,601,1418,685)!=null?4:0);
    }
    static boolean dryMatch(DailyPage p,boolean dry,int local){
        // The normal chart and fleet title disappear on this single-button page.
        return dry&&p.plain()&&p.rows.size()<=7&&p.count("回港")<=1&&p.count("前进")==0&&
            !p.has("补给|继续战斗|损管|道具|是否|使用|撤退|追击|回母港|选择|修理|出击|战斗结果|点击继续")&&
            dryLabels(p)!=0&&(dryLabels(p)|local)==7;
    }
    private boolean forced(DailyPage p,Bitmap b,boolean log)throws Exception{
        if(!depleted(count,attempts)||(!state.matches("exp|drop")&&!resumedReturn)||!p.plain()||p.rows.size()>7)return false;
        int mask=dryLabels(p),extra=0;
        if(mask!=0&&mask!=7){
            Vision reader=inspector.reportReader();
            if((mask&1)==0&&"舰队中有舰船燃料耗尽".equals(reader.strip(b,920,391,1876,499,.91)))extra|=1;
            if((mask&2)==0&&"舰队无法继续前进".equals(reader.strip(b,1195,508,1606,576,.91)))extra|=2;
            if((mask&4)==0&&"回港".equals(reader.strip(b,1353,629,1460,691,.94)))extra|=4;
        }
        if(log)android.util.Log.i("LadyLexStatus","sea return labels="+mask+"/"+extra+" lines="+p.rows.size());
        return dryMatch(p,depleted(count,attempts),extra);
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
    // At formation only, a portrait can obscure the left part of the title.
    // The previous two scout frames had to identify the entire map. Never use
    // this fallback for a new encounter, an advance or a clearance decision.
    static boolean maskedFlagship(DailyPage p,String code,String name,String after,Bitmap b,Vision v)throws Exception{
        if(!"2-6".equals(code)||!("scout".equals(after)||"detour".equals(after))||
           !p.at("选择阵型",1718,75)||p.count("选择阵型")!=1||p.has("演习|决战|战役|活动海域|出征准备")||
           Arena.formation(p,"单横阵")<0)return false;
        int names=0,seen=0;
        boolean suffix=false;
        for(Inspection.Line r:p.rows){
            if(r.x>78&&r.x<379&&r.y>503&&r.y<587&&r.score>=.84){
                if(r.score<.91||!Passage.normalize(name).equals(Passage.normalize(r.text)))return false;
                names++;
            }
            if(r.x<668||r.x>1195||r.y>104||r.score<.65)continue;
            String text=Chart.normalize(r.text);
            if(r.x>=972&&r.x<1060&&r.y>13&&r.y<69&&text.matches("(?:前?哨)?北方地区")){
                if(++seen>1)return false;
                suffix=r.score>=.93;
            }else if(text.matches(".*(?:[0-9]+-[0-9]|[一-龥]{2,}).*"))return false;
        }
        if(names!=1)return false;
        if(suffix)return true;
        if(b==null||v==null)return false;
        boolean narrow="北方地区".equals(v.strip(b,1031,33,1167,83,.93));
        boolean wide="北方地区".equals(v.strip(b,1027,30,1174,87,.93));
        if(!narrow||!wide)android.util.Log.i("LadyLexStatus","sea title reads="+narrow+"/"+wide);
        return narrow&&wide;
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
        android.util.Log.i("LadyLexStatus","sea state="+state+" battles="+count+" detours="+attempts);
        String last="",previousDrop=null,priorTrace="";
        long end=SystemClock.elapsedRealtime()+30000;
        int uncertain=0;
        int priorY=0,lastMask=0,firstMask=0,finalMask=0;
        boolean earlierPermit=false,priorSub=false;
        String lastOpponent="";
        char previousNode='?';
        DailyPage.Candidate priorTurn=null;
        // Authorization to advance belongs only to this uninterrupted fight, never a resumed dialog.
        while(device.live()&&SystemClock.elapsedRealtime()<end){
            DailyPage p;
            int mask=0,result,y;
            String formation=antisub?"单横阵":"单纵阵";
            boolean badge,green,dry,permit,leader;
            char node='?';
            Bitmap b=device.frame();
            try{
                p=new DailyPage(inspector.readFrame(b));
                y=Arena.formation(p,formation);
                String flag=plan.roster.getJSONObject(0).getString("name");
                leader=y<=0||flagship(p,plan.code,flag)||maskedFlagship(p,plan.code,flag,state,b,inspector.reportReader());
                if(state.equals("detour")&&"2-5".equals(plan.code)&&encounter(p,plan.code))node=node25(b);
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
                permit=!returnOnly&&BattleReport.permit(p,plan,count,attempts,firstMask,finalMask,
                    BattleReport.local(b,inspector.reportReader()));
            }finally{b.recycle();}
            if(atPort(p)){
                if(!last.equals("port")){last="port";waitFor(440);continue;}
                if(!memory.edit().clear().commit())throw new IllegalStateException("母港已确认，记录未能更新");
                return plan.code+"本次已结束，核对通关标记";
            }
            if(System.currentTimeMillis()<started||System.currentTimeMillis()-started>45*60000L)
                throw new IllegalStateException("战斗已超过核验时限，停止出击");
            String drop=badge?arrival(p,true):null;
            if(uncertain==1&&state.equals("exp"))android.util.Log.i("LadyLexStatus","sea reward shape="+badge+
                " group="+p.has("舰|潜艇")+" symbol="+p.has("★")+" lines="+p.rows.size());
            String screen=dry?"forced":drop!=null?"drop":encounter(p,plan.code)?"scout":y>0?"formation":
                Arena.decline(p)?"night":result==1?"report":result==2?"exp":decision(p,plan.code)?"choice":"";
            if(!screen.isEmpty()){
                if(!may(state,screen)&&!finishReturn(state,reason,depleted(count,attempts),resumedReturn,screen))throw new IllegalStateException("同一步骤未确认完成，没有再次点击");
                if(result>0&&!ownTitle(p))throw new IllegalStateException("战斗编队不明，停止核对");
                if(y>0&&!leader){
                    if(uncertain==0)android.util.Log.i("LadyLexStatus","sea selection header="+p.at("选择阵型",1718,75)+
                        " name="+p.has(java.util.regex.Pattern.quote(plan.roster.getJSONObject(0).getString("name")))+
                        " north="+p.has("北方地区")+" title="+p.has(Chart.label(plan.code)));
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
                boolean scout=screen.equals("scout");
                boolean submarine=scout&&seesSub(p,plan.code);
                DailyPage.Candidate turn=scout?detour(p,plan.code,count,attempts):null;
                String opponent=scout?enemyTypes(p):"";
                String observed=scout&&plan.code.equals("7-4")?enemyTypes(p,true):opponent;
                if(scout&&state.equals("detour")&&last.isEmpty())
                    android.util.Log.i("LadyLexStatus","sea target="+node+" prior="+previousEnemy+" now="+opponent);
                if(scout&&state.equals("detour")&&!changedEnemy(previousEnemy,opponent)&&
                   !moved25(plan.code,count,attempts,previousEnemy,opponent,node)){
                    if(++uncertain>7)throw new IllegalStateException("迂回后未确认新敌情，未重复点击");
                    last="";waitFor(760);continue;
                }
                if(scout&&p.has("战术[迁迂]回")&&turn==null&&
                   attempts<detourLimit(plan.code)&&!depleted(count,attempts+1)){
                    if(++uncertain>5)throw new IllegalStateException("战术迂回按钮未确认，未开始战斗");
                    last="";waitFor(540);continue;
                }
                if(last.equals(screen)&&(y<=0||Math.abs(priorY-y)<=6)&&Objects.equals(drop,previousDrop)&&
                   (!scout||priorSub==submarine&&previousNode==node&&lastOpponent.equals(opponent)&&(turn==null?priorTurn==null:
                      priorTurn!=null&&Math.abs(turn.x-priorTurn.x)<9&&Math.abs(turn.y-priorTurn.y)<9))){
                    android.util.Log.i("LadyLexStatus","sea verified="+screen+" battles="+count);
                    if(scout){
                        // Only six class codes. A repeated formation is useful
                        // when diagnosing loops, never proof of map progress.
                        if(plan.code.matches("7-[45]|8-[1-5]")&&!opponent.isEmpty())
                            android.util.Log.i("LadyLexStatus","sea encounter="+opponent+" prior="+count);
                        if(depleted(count,attempts)||returnOnly)throw new IllegalStateException("未取得下一节点出击许可");
                        trace.scout(observed.equals(priorTrace)?observed:"");
                        antisub=submarine&&escort();
                        if(turn!=null){
                            previousEnemy=turn.key;attempts++;
                            device.stage("战术迂回"+attempts);
                            guarded(p,"detour",turn.x,turn.y,3450);
                        }else{
                            device.stage(antisub?"敌方有潜艇":"核对敌方");
                            guarded(p,"scout",1694,995,1450);
                        }
                    }else if(screen.equals("formation")){
                        if(depleted(count,attempts)||returnOnly)throw new IllegalStateException("油弹不足或战斗中断，未选阵");
                        device.stage("选择"+formation);
                        count++;guarded(p,"fight",1740,y+24,2400);
                    }else if(screen.equals("night")){
                        device.stage("不追击");
                        guarded(p,"night",1240,681,2120);
                    }else if(result>0){
                        if(result==1){
                            if(!returnOnly&&green&&mask!=63&&!danger(p))throw new IllegalStateException("战报舰船身份未确认，停在结算页");
                            trace.report(count);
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
                        android.util.Log.i("LadyLexStatus","sea supplies="+BattleReport.gaugeLog(p)+
                            " checks="+earlierPermit+"/"+permit+" detours="+attempts);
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
                priorTrace=observed;priorTurn=turn;lastOpponent=opponent;previousNode=node;
                last=screen;priorY=y;previousDrop=drop;priorSub=submarine;earlierPermit=permit;lastMask=mask;waitFor(420);continue;
            }
            if(uncertain==1||!p.safe())android.util.Log.i("LadyLexStatus","sea pending="+state+" controls="+
                p.count("开始战斗")+"/"+p.count("撤退")+"/"+p.count("选择阵型")+"/"+p.count("战斗结果")+
                " result="+p.has("点击继续")+"/"+p.count("MVP")+"/"+p.plain()+"/"+danger(p)+" title="+p.has(Chart.label(plan.code))+" enemy="+p.has("敌方")+" own="+ownTitle(p)+" safe="+p.safe());
            // Let the moving description settle. Still require the full Arena guard before any tap.
            if(state.matches("scout|detour")&&p.count("选择阵型")==1&&p.has("锁定")&&++uncertain<=5){
                last="";waitFor(620);continue;
            }
            if(!p.safe()||p.has("确定|确认|是否|弹窗|重连|警告|使用道具|大破进击|损害管制|购买|付费"))break;
            if((p.has("选择阵型|战斗结果|点击继续|开始战斗|前进|回港|夜战|追击")||!state.matches("fight|night"))&&++uncertain>9)break;
            last="";waitFor(1070);
        }
        throw new IllegalStateException("战斗画面未确认，未继续操作");
    }
}
