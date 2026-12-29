package io.ladylex.assistant;

import android.graphics.Bitmap;
import android.content.Context;
import android.content.SharedPreferences;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** One identified sea and one roster. Never accept gestures, URLs, or coordinates from the WebView. */
final class Passage {
    final String code;
    final int fleet;
    final boolean extraAir;
    final JSONArray roster;
    private long supplyDay=-1;
    private boolean replenished;
    private Vision vision;
    private Vision.Device device;
    private Inspection inspector;
    Passage(JSONObject request)throws Exception{this(request,false);}
    Passage(JSONObject request,boolean launching)throws Exception{
        extraAir=launching&&Boolean.TRUE.equals(request.opt("extraAir"));
        code=request.getString("code");
        fleet=request.getInt("fleet");
        roster=request.getJSONArray("roster");
        if(request.length()!=(extraAir?4:3)||!Chart.known(code)||!(request.get("fleet") instanceof Integer)||
            fleet<1||fleet>4||roster.length()!=6)throw new IllegalArgumentException("出击前检查参数不完整");
        Set<String> unique=new HashSet<>();
        for(int i=0;i<6;i++){
            JSONObject r=roster.getJSONObject(i);
            String name=r.getString("name"),type=r.getString("type");
            JSONArray gear=r.getJSONArray("gear");
            if(r.length()!=4||!(r.get("level") instanceof Integer)||r.getInt("level")<1||r.getInt("level")>120||
               !name.matches("[\\p{L}0-9（）().· /-]{1,35}")||!unique.add(normalize(name))||
               !Daily.suitable(Collections.nCopies(6,type),true)||type.equals("空位")||
               gear.length()<2||gear.length()>4)throw new IllegalArgumentException("请核对六名成员和实装");
            for(int j=0;j<gear.length();j++)if(!(gear.get(j) instanceof String)||gear.getString(j).isEmpty()||
                gear.getString(j).length()>80)throw new IllegalArgumentException("装备记录不完整");
        }
    }
    // A verified non-BC lead routes the existing pair of BBs and pair of
    // CVs via C. Other groups must not inherit its fuel/steel assumptions.
    boolean northShortcut()throws Exception{
        if(!code.equals("2-6")||fleet!=3||roster.length()!=6)return false;
        JSONObject first=roster.getJSONObject(0);
        if(!first.getString("type").matches("重巡|轻母|装母")||first.getInt("level")<90||
           first.getJSONArray("gear").length()!=4)return false;
        String[] types={"航母","战列","航母","驱逐","战列"};
        for(int n=1;n<6;n++){
            JSONObject member=roster.getJSONObject(n);
            if(!types[n-1].equals(member.getString("type"))||member.getInt("level")<75)return false;
        }
        return true;
    }
    // The daily job only visits the preparation screen. No request from the
    // WebView can choose a map, supply names or arm a sortie through this path.
    private Passage(int number,JSONArray ships,long day){
        code="1-1";fleet=number;roster=ships;supplyDay=day;extraAir=false;
    }
    static boolean dailyReady(JSONObject team,int number){
        if(number<1||number>4||team==null||team.optInt("team")!=number)return false;
        JSONArray ships=team.optJSONArray("ships");
        if(ships==null||ships.length()!=6)return false;
        Set<String> names=new HashSet<>();
        for(int i=0;i<6;i++){
            JSONObject m=ships.optJSONObject(i);
            if(m==null||m.optInt("position",-1)!=i||!(m.opt("level") instanceof Integer)||
               m.optInt("level")<1||m.optInt("level")>120||
               !m.optString("name").matches("[\\p{L}0-9（）().· /-]{1,35}")||!names.add(normalize(m.optString("name")))||
               !Daily.suitable(Collections.nCopies(6,m.optString("type")),false)||
               !m.optString("hp").replace('／','/').matches("([1-9][0-9]{0,2})/\\1"))return false;
        }
        return !names.contains("");
    }
    boolean validSupplyDay(){return supplyDay<0||supplyDay==Main.dailyDate();}
    static String refuelDaily(int number,long day,Vision v,Vision.Device d,Inspection nav)throws Exception{
        nav.enterLineup(v,d);
        JSONObject team=new FleetRead(v,d).supplyTeam(number);
        nav.atHome();
        String label="第"+number+"队";
        if(!dailyReady(team,number))return label+"人员或满耐久未核实，跳过补给";
        Passage job=new Passage(number,team.getJSONArray("ships"),day);
        job.vision=v;job.device=d;job.inspector=nav;
        if(!job.validSupplyDay())return "任务已换日，未补给";
        Chart chart=job.find();
        if(!chart.open())throw new IllegalStateException("未确认补给入口");
        d.stage("只检查补给");
        job.tap(chart.page,1089,481,2100);
        int overBudget=0;
        try{job.prepare(true);}
        catch(Provision.AirLimit limit){
            // We have not spent anything. Recheck both return controls
            // independently so a budget skip cannot stall the other dailies.
            nav.sync();nav.step("leaveSupply");overBudget=limit.quote;
        }finally{d.liftPanel(false);}
        nav.sync();nav.step("returnPrep");job.chart();nav.step("returnChart");nav.atHome();
        if(overBudget>0)return label+"舰载机补给需"+overBudget+"铝，超过默认 0.5% 上限，跳过补给";
        return label+(job.replenished?"已补给，油弹已满":"油弹已满，跳过补给");
    }
    private void tap(DailyPage p,int x,int y,int ms){
        int u=Math.round(x*p.page.optInt("width")/1920f),v=Math.round(y*p.page.optInt("height")/1080f);
        if(!device.live()||!device.move(u,v,u,v,0)||!RunSafety.waitFor(device::live,ms))
            throw new IllegalStateException("推图检查中断");
    }
    private Chart chart()throws Exception{
        Chart first=null;
        for(int n=0;n<5;n++){
            DailyPage p=new DailyPage(inspector.sync());
            Chart c=Chart.parse(p);
            if(c!=null&&c.same(first))return c;
            if(c==null&&(n==1||n==4))Chart.diagnose(p);
            if(!device.live()||c==null&&!p.plain()&&n>=1)break;
            if(c==null&&n<4&&!RunSafety.waitFor(device::live,380))break;
            first=c;
        }
        throw new IllegalStateException("海域标题或章节不清，没有进入关卡");
    }
    private Chart find()throws Exception{
        device.stage("核对海域");
        device.liftPanel(false);
        inspector.atHome();inspector.step("sail");
        int remembered=otherTab(new DailyPage(inspector.sync()));
        if(remembered!=0){
            DailyPage next=new DailyPage(inspector.sync());
            if(remembered!=otherTab(next))throw new IllegalStateException("出征菜单变化，未切换");
            device.stage("切到出征");
            tap(next,337,49,1780);
        }
        Chart current=chart();
        int world=Chart.world(code);
        for(int i=0;i<14;i++){
            device.stage("海域"+current.code);
            if(code.equals(current.code))return current;
            if(world==current.section&&current.code.compareTo(code)<0){
                if(current.locked)break;
                String expected=world+"-"+(current.code.charAt(current.code.length()-1)-'0'+1);
                tap(current.page,1862,557,1700);
                current=chart();
                if(!current.code.equals(expected))break;
            }else{
                int delta=world-current.section;
                if(delta==0)delta=world==1?1:-1;
                int dir=Integer.signum(delta);
                int next=current.section+dir;
                Inspection.Line line=null;
                for(int distance=Math.min(2,Math.abs(delta));distance>=1;distance--){
                    next=current.section+dir*distance;
                    if((line=current.chapter(next))!=null)break;
                }
                if(line==null)break;
                tap(current.page,(int)line.x+50,(int)line.y+23,1700);
                current=chart();
                if(current.section!=next)break;
            }
        }
        throw new IllegalStateException("章节没有按预期变化，未进入关卡");
    }
    private int otherTab(DailyPage p)throws Exception{
        if(!p.at("出征",300,22))return 0;
        if(Voyages.list(p))return 1;
        if(Daily.opponents(p))return 2;
        return inspector.action("backFromBattle",p.page)!=null?3:0;
    }
    static String normalize(String s){
        String text=Chart.normalize(s).replaceAll("[.·－‐‑–—-]","").toUpperCase(Locale.ROOT);
        // The in-game ship card and our catalogue use different spellings.
        return "大鳳".equals(text)?"大凤":text;
    }
    boolean matches(List<String> slots)throws Exception{
        if(slots==null||slots.size()!=12)return false;
        for(int i=0;i<6;i++){
            JSONObject r=roster.getJSONObject(i);
            if(!r.getString("type").equals(slots.get(i*2))||!Integer.toString(r.getInt("level")).equals(slots.get(i*2+1)))return false;
        }
        return true;
    }
    String checkTeam(JSONObject team)throws Exception{
        JSONArray ships=team.getJSONArray("ships");
        if(team.getInt("team")!=fleet||ships.length()!=6)return "六名成员未读全";
        for(int i=0;i<6;i++){
            JSONObject a=roster.getJSONObject(i),b=ships.getJSONObject(i);
            String position="第"+(i+1)+"位";
            if(b.getInt("position")!=i||!normalize(a.getString("name")).equals(normalize(b.getString("name")))||
               !a.getString("type").equals(b.getString("type"))||a.getInt("level")!=b.getInt("level"))return position+"舰名或等级变化";
            String hp=b.optString("hp","").replace('／','/');
            if(!hp.matches("([1-9][0-9]{0,2})/\\1"))return position+"耐久不满或读数不明";
            JSONArray detail=b.optJSONArray("outfit");
            if(detail==null||detail.length()<2||detail.length()>5)return position+"未读到装备";
            int size=a.getJSONArray("gear").length();
            for(int n=0;n<detail.length();n++){
                JSONArray read=detail.getJSONArray(n);
                if(read.length()!=4)return position+"装备槽不清";
                for(int j=0;j<4;j++)if(!Boolean.valueOf(j<size).equals(read.getJSONObject(j).opt("on")))
                    return position+"第"+(j+1)+"格装备状态不符";
            }
        }
        return "";
    }
    private DailyPage prepare(boolean supply)throws Exception{
        device.stage(supplyDay>=0?"核对补给队":"核对出征队");
        device.liftPanel(true);
        if(!RunSafety.waitFor(device::live,550))throw new IllegalStateException("检查已打断");
        int previous=0;
        boolean wasFull=false,used=false;
        List<String> first=null;
        for(int n=0;n<6;n++){
            Bitmap frame=device.frame();
            int number;DailyPage p;boolean full=false;
            List<String> slots=null;
            try{
                p=new DailyPage(vision.scan(frame));
                number=Vision.activeFleet(frame);
                if(!Arena.prepPage(p)||number<1||number>4)throw new IllegalStateException("出征准备或队号待核对");
                if(number==fleet){
                    if(!Vision.practiceHealthy(frame))throw new IllegalStateException("未核实六艘满耐久，停止出征");
                    full=Vision.practiceStocked(frame);
                    slots=Arena.layout(p,vision,frame);
                    if(!matches(slots))throw new IllegalStateException("准备页与港区舰种或等级不符，未出征");
                }
            }finally{frame.recycle();}
            if(n%2==0){previous=number;first=slots;wasFull=full;continue;}
            if(number!=previous||wasFull!=full||!Objects.equals(slots,first))throw new IllegalStateException("编队变化，未出征");
            if(number==fleet){
                if(full)return p;
                if(!supply||used||p.count("快速补给")!=1||!p.at("快速补给",508,822))throw new IllegalStateException("油弹未满，未出征");
                device.stage("常规补给");
                used=true;tap(p,578,846,1700);
                Provision.replenish(this,vision,device,inspector);
                replenished=true;
                continue;
            }
            if(n==1)tap(p,213+(fleet-1)*235,171,1500);
        }
        throw new IllegalStateException("未切换到所选出征队");
    }
    static Passage pending(SharedPreferences memory)throws Exception{
        if(!memory.contains("state"))throw new IllegalStateException("没有待核对出征");
        return new Passage(new JSONObject().put("code",memory.getString("code","")).put("fleet",memory.getInt("fleet",0))
            .put("roster",new JSONArray(memory.getString("roster","[]"))));
    }
    private void record(JSONArray pages)throws Exception{
        if(pages.length()>0)pages.remove(0);
        pages.put(new JSONObject().put("kind","sea").put("code",code).put("cleared",true));
    }
    private String finishTrip(SeaBattle trip,JSONArray pages)throws Exception{
        trip.run();
        device.stage("核对通关");
        Chart result=Chart.parse(new DailyPage(inspector.sync()));
        // Returning from a normal battle often goes directly to the selected sea.
        // Re-read its mark in place before leaving, even if the map was previously unmarked.
        if(result!=null&&result.code.equals(code)){
            Chart again=chart();
            if(!result.same(again))throw new IllegalStateException("海域通关标记有变化，未更新");
            result=again;
        }else{
            inspector.awaitHome(vision,device);
            result=find();
        }
        if(result.cleared&&result.code.equals(code))record(pages);
        inspector.step("returnChart");
        inspector.atHome();
        return code+(result.cleared?"已核实通关，回到母港":"已结束，尚未通关")+trip.tripLog();
    }
    String run(Context ctx,Vision v,Vision.Device d,Inspection inspection,JSONArray pages,String kind)throws Exception{
        if(supplyDay>=0)throw new IllegalStateException("日常补给不可出征");
        vision=v;device=d;inspector=inspection;
        inspector.bind(v,d);
        SharedPreferences memory=ctx.getSharedPreferences("sea-in-progress",0);
        SeaBattle trip=new SeaBattle(memory,this,d,inspection);
        if(kind.equals("resumeSea")){
            if(!trip.load())throw new IllegalStateException("没有待核对的战斗");
            return finishTrip(trip,pages);
        }
        boolean launch=kind.equals("advance");
        if(memory.contains("state"))throw new IllegalStateException("先核对上一次战斗，未再次出征");
        KitEvidence kit=new KitEvidence(ctx);
        if(launch)Provision.probe(this,v,d);
        inspector.awaitHome(v,d);
        inspector.enterLineup(v,d);
        JSONObject team=new FleetRead(v,d).inspectTeam(fleet,this,kit);
        inspector.atHome();
        String reason=checkTeam(team);
        pages.put(team.put("preflight",code).put("review",reason));
        if(!reason.isEmpty())return reason+"，未出征";
        if(launch){
            try{kit.requireReady(this,team);}
            catch(IllegalStateException e){team.put("review",e.getMessage());return e.getMessage();}
        }
        Chart target=find();
        if(target.cleared||target.locked){
            inspector.step("returnChart");inspector.atHome();
            String result=target.cleared?"已通关，跳过":"尚未解锁";
            if(target.cleared)record(pages);
            team.put("review",result);
            return code+result;
        }
        device.stage("检查"+code);
        tap(target.page,1089,481,2100);
        DailyPage prep;
        try{prep=prepare(launch);}
        catch(IllegalStateException e){team.put("review",e.getMessage());throw e;}
        device.liftPanel(false);
        if(launch){
            trip.arm(team);
            pages.remove(0);
            device.stage("出征"+code);
            tap(prep,1698,992,2350);
            return finishTrip(trip,pages);
        }
        inspector.sync();inspector.step("returnPrep");
        chart();inspector.step("returnChart");inspector.atHome();
        team.put("review","六艘满耐久、油弹充足，已返回母港");
        return code+"检查通过，未出征";
    }
}
