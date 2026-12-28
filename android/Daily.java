package io.ladylex.assistant;

import android.content.Context;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.*;

/** Android-only runner. All gestures originate from current, verified game pages. */
final class Daily {
    private final Context context;
    private final DailyRules rules;
    private final DailyRules.Book book;
    private final List<String> log=new ArrayList<>();
    private final Set<String> claimed=new HashSet<>();
    private final Set<String> verifiedTasks=new LinkedHashSet<>();
    private boolean firstSortie,firstExercise;
    private Vision vision;
    private Vision.Device device;
    private Inspection inspection;
    private final DailyRules.Goals goals=new DailyRules.Goals();
    private final long day=Main.dailyDate();
    Daily(Context context,DailyRules rules){
        this.context=context;this.rules=rules;
        book=new DailyRules.Book(rules,context.getSharedPreferences("daily-limits",Context.MODE_PRIVATE));
    }
    boolean finishing(){return !rules.resume.isEmpty();}
    void finishExercise(Vision v,Vision.Device d,Inspection nav,JSONArray pages)throws Exception{
        if(!finishing())throw new IllegalStateException("没有未完演习");
        nav.bind(v,d);
        new Arena(nav,v,d,rules).resume();
        record("已结算上次演习，未重新挑战");
        d.stage("核对演习进度");
        nav.tasks(v,d,pages);
        new Bath(context,v,d).inspectStock(pages);
    }
    boolean voyageSelected(){return rules.expedition;}
    boolean claimSelected(){return rules.claim;}
    void record(String result){
        android.util.Log.i("LadyLexStatus","daily "+result);
        log.add(result);
    }
    String report(String why){return "日常 · "+why+(log.isEmpty()?"":"｜"+String.join("，",log));}
    void run(Vision vision,Vision.Device device,Inspection inspection,JSONArray pages)throws Exception{
        this.vision=vision;this.device=device;this.inspection=inspection;
        JSONArray initial=new JSONArray();
        inspection.tasks(vision,device,initial);
        for(int i=0;i<initial.length();i++)goals.add(initial.getJSONObject(i));
        record("已检查"+initial.length()+"页");
        android.util.Log.i("LadyLexStatus","daily due build="+goals.builds()+" repair="+goals.due("repair")+
            " expedition="+goals.expeditions()+" supply="+goals.due("supply")+" arena="+goals.practice());
        if(rules.count>0)build(initial.getJSONObject(0));
        maintenance(goals,rules.supply,rules.repair);
        if(rules.expedition){
            if(goals.expeditions())record(new Voyages(context).run(inspection,device,0).message());
            else record("远征无未完成目标");
        }
        if(rules.exercise){
            if(goals.practice()>0)exercise(goals);
            else record("无未完成的演习胜利目标");
        }
        if(rules.claim&&Main.dailyDate()==day)claim();
        inspection.atHome();
        device.stage("回看任务");
        inspection.tasks(vision,device,pages);
        if((firstSortie||firstExercise)&&Main.dailyDate()==day){
            boolean opened=firstSortie&&goals.checkAfterClaim(rules.supply,rules.repair);
            DailyRules.Goals after=new DailyRules.Goals();
            for(int i=0;i<pages.length();i++)after.add(pages.getJSONObject(i));
            boolean supply=opened&&rules.supply&&goals.unseen("supply")&&after.due("supply")>0;
            boolean repair=opened&&rules.repair&&goals.unseen("repair")&&after.due("repair")>0;
            boolean practice=goals.nextPractice(after,rules.exercise,firstExercise);
            if(supply||repair||practice){
                record("首胜领奖后发现新任务");
                maintenance(after,supply,repair);
                if(practice){
                    device.stage("演习还差"+after.practice()+"胜");
                    exercise(after);
                }
                if(rules.claim&&Main.dailyDate()==day)claim();
                inspection.atHome();
                // Return just the final snapshot. Avoid treating the two states as conflicting.
                while(pages.length()>0)pages.remove(pages.length()-1);
                device.stage("复核新任务");
                inspection.tasks(vision,device,pages);
            }
        }
        inspection.yard(pages);
        new Bath(context,vision,device).inspectStock(pages);
    }
    private void maintenance(DailyRules.Goals current,boolean supply,boolean repair)throws Exception{
        if(supply){
            if(current.due("supply")<=0)record(current.skipReason("supply"));
            else if(Main.dailyDate()!=day)record("任务已换日，未补给");
            else record(Passage.refuelDaily(rules.supplyFleet,day,vision,device,inspection));
        }
        if(repair){
            if(current.due("repair")<=0)record(current.skipReason("repair"));
            else if(Main.dailyDate()!=day)record("任务已换日，未修理");
            else record(new Bath(context,vision,device).daily());
        }
    }
    static List<Inspection.Line> lines(JSONObject p)throws Exception{
        int w=p.getInt("width"),h=p.getInt("height");
        JSONArray a=p.getJSONArray("lines");
        if(h<640||h>4320||Math.abs((double)w/h-16.0/9)>.018||a.length()>200)
            throw new IllegalStateException("当前不满足横屏要求");
        List<Inspection.Line> result=new ArrayList<>();
        for(int i=0;i<a.length();i++)result.add(new Inspection.Line(a.getJSONObject(i),w,h));
        return result;
    }
    private void tap(JSONObject p,int x,int y,int delay){
        int a=Math.round(x*p.optInt("width")/1920f),b=Math.round(y*p.optInt("height")/1080f);
        if(!device.live()||!device.move(a,b,a,b,0))throw new IllegalStateException("当前操作被中断");
        SystemClock.sleep(delay);
    }
    static int idle(JSONObject p)throws Exception{
        int chosen=-1;
        for(Inspection.Line row:lines(p)){
            if(!row.text.equals("开始建造")||row.x<1422||row.x>1608||row.score<.92)continue;
            for(int i=0;i<4;i++)if(Math.abs(row.y-309-211*i)<27&&(chosen<0||chosen>i))chosen=i;
        }
        return chosen;
    }
    private DailyPage questPage()throws Exception{
        JSONObject page=inspection.sync();
        if(inspection.action("backFromQuest",page)==null)throw new IllegalStateException("任务页已变化，停止领奖");
        return new DailyPage(page);
    }
    static String firstClaim(String raw){
        String key=java.text.Normalizer.normalize(raw,java.text.Normalizer.Form.NFKC);
        if(key.matches("击退敌军舰队\n任务目标:?舰队出征,获得(?:一次胜利|1次胜利)?"))return "d_first";
        if(key.matches("常规\\[演习\\]\n任务目标:?获得1次舰队演习胜利"))return "d_exercise";
        return null;
    }
    // Never forward raw OCR to the checklist. Only an exact pair on its own tab
    // and a confirmed reward can complete a fixed-count task.
    static String taskReceipt(String tab,String raw){
        String key=java.text.Normalizer.normalize(raw,java.text.Normalizer.Form.NFKC);
        String[] card=key.split("\n任务目标:?",-1);
        if(card.length!=2)return null;
        return DailyRules.Goals.receipt(tab,card[0],card[1]);
    }
    void deliverReceipts(){
        if(Main.dailyDate()!=day)return;
        if(firstSortie)Main.receipt("d_first");
        if(firstExercise)Main.receipt("d_exercise");
        for(String key:verifiedTasks)Main.receipt(key);
    }
    private void claim()throws Exception{
        int previous=claimed.size();
        device.stage("任务奖励");
        inspection.atHome();inspection.step("quests");
        for(String tab:new String[]{"day","week","events"}){
            inspection.step(tab);
            Set<List<String>> visited=new HashSet<>();
            int scrolls=0;
            while(device.live()){
                DailyPage page=questPage();
                DailyPage.Candidate r=page.prize();
                if(r!=null){
                    DailyPage again=questPage();
                    if(!r.same(again.prize())||!claimed.add(r.key)||claimed.size()>24)
                        throw new IllegalStateException("任务奖励未能核实，没有继续领取");
                    if(Main.dailyDate()!=day)throw new IllegalStateException("任务已换日，未继续领奖");
                    tap(again.page,r.x,r.y,1520);
                    String receipt=null;
                    boolean verified=false,previousValid=false;
                    for(int i=0;i<6&&device.live();i++){
                        String frame=inspection.taskReward();
                        if(receipt!=null&&frame!=null&&!receipt.equals(frame))break;
                        if(frame!=null&&previousValid&&frame.equals(receipt)){verified=true;break;}
                        previousValid=frame!=null;
                        if(previousValid)receipt=frame;
                        if(!RunSafety.waitFor(device::live,360))break;
                    }
                    if(!verified)
                        throw new IllegalStateException("已点任务领奖，未确认回执，停止重复操作");
                    tap(again.page,959,621,1610);
                    if(r.same(questPage().prize()))throw new IllegalStateException("奖励按钮未变化，停止重复操作");
                    String key=tab.equals("day")?firstClaim(r.key):null;
                    if("d_first".equals(key))firstSortie=true;
                    else if("d_exercise".equals(key))firstExercise=true;
                    else{
                        String id=taskReceipt(tab,r.key);
                        if(id!=null)verifiedTasks.add(id);
                    }
                    continue;
                }
                if(page.count("领取奖励")>0)throw new IllegalStateException("有待领取任务，按钮或任务名称不清");
                List<String> key=new ArrayList<>();
                for(Inspection.Line row:page.rows)if(row.text.startsWith("任务目标"))key.add(row.text);
                Collections.sort(key);
                if(key.isEmpty()||!visited.add(key)||++scrolls>=inspection.maxPages()||
                        inspection.action("scroll",page.page)==null)break;
                inspection.step("scroll");
            }
        }
        inspection.step("backFromQuest");inspection.atHome();
        int count=claimed.size()-previous;
        record(count==0?"未见可领任务奖励":"已领任务奖励"+count+"项");
    }
    static boolean suitable(List<String> slots,boolean skipSubs){
        if(slots==null||slots.size()!=6)return false;
        int occupied=0;
        for(String type:slots){
            if(type==null)return false;
            if(type.equals("空位"))continue;
            if(type.matches("潜艇|炮潜|导潜|潜母")){if(skipSubs)return false;}
            else if(!type.matches("战列|战巡|航母|轻母|装母|航战|轻巡|重巡|大巡|雷巡|航巡|导巡|驱逐|导驱|防驱|重炮|补给|导战|防巡|防战"))return false;
            occupied++;
        }
        return occupied>0;
    }
    static boolean opponents(DailyPage p){
        return p.plain()&&!p.has("出征准备|对手舰队详情|更换对手|战斗结果|夜战|购买|确定")&&
            p.at("演习",550,22)&&p.at("出征",300,22)&&p.at("远征",796,22)&&p.at("战役",1040,22)&&p.at("决战",1290,22)&&
            (p.has("特殊舰队|驻防舰队|好友演习|演习对手")||Arena.listRows(p)>=3);
    }
    static boolean details(DailyPage p){
        return p.plain()&&p.has("演习")&&p.count("对手舰队详情")==1&&p.has("驻防舰队")&&
            p.only("挑战",1482,720,1767,823)!=null&&!p.has("出征准备|出击|战斗结果");
    }
    private void exercise(DailyRules.Goals last)throws Exception{
        final int limit=last.practice();
        for(int n=0;n<limit;n++){
            if(Main.dailyDate()!=day){record("任务已换日，结束演习");return;}
            Arena game=new Arena(inspection,vision,device,rules,
                context.getSharedPreferences("practice-changes",Context.MODE_PRIVATE));
            String result;
            try{result=game.run();}
            finally{for(String note:game.changes)record(note);}
            record(result);
            if(!game.settled||n+1>=limit)return;
            device.stage("核对演习进度");
            JSONArray after=new JSONArray();
            inspection.tasks(vision,device,after);
            DailyRules.Goals updated=new DailyRules.Goals();
            for(int k=0;k<after.length();k++)updated.add(after.getJSONObject(k));
            if(!last.anotherWin(updated)){
                record("三胜进度未确认增加，结束演习");
                return;
            }
            last=updated;
            device.stage("演习还差"+last.practice()+"胜");
        }
    }
    private void build(JSONObject stock)throws Exception{
        int due=goals.builds();
        if(due==0){record("无明确未完成建造");return;}
        String target=Factory.recipe(context,rules.target);
        if(!Factory.affordable(Factory.resources(stock),target)){record("资源不足或未核实，跳过建造");return;}
        device.stage("核对建造");inspection.openYard();
        JSONObject first=inspection.fresh(),second=inspection.fresh();
        int[] inventory=inspection.inventory(second);
        if(!Arrays.equals(inventory,inspection.inventory(first))||!book.reconcile(inventory))
            throw new IllegalStateException("上次建造待核对，停止追加");
        int remaining=book.allowed(inventory[0],due);
        int slot=idle(second);
        if(remaining<1||slot<0){record("建造已跳过");inspection.leaveYard();return;}
        if(idle(first)!=slot)throw new IllegalStateException("建造空位变化");
        device.stage("核对单次配方");
        tap(second,1579,332+211*slot,1620);
        Factory factory=new Factory(context);
        Factory.Form order=factory.setFormula(vision,device,target,inventory);
        if(!rules.target.isEmpty()){
            tap(order.page,1725,609,1760);
            throw new IllegalStateException("正在核对目标是否可建造，未下单");
        }
        if(!Factory.low(order.value)||!device.live()||book.allowed(inventory[0],due)!=1)
            throw new IllegalStateException("单次建造条件已变化");
        book.beforeTap(inventory,due);
        device.stage("正常建造一艘");
        tap(order.page,1720,955,2800);
        JSONObject after=inspection.fresh(),again=inspection.fresh();
        int[] receipt=inspection.inventory(again);
        if(idle(after)==slot||idle(again)==slot||!Arrays.equals(receipt,inspection.inventory(after))||
                !book.reconcile(receipt))throw new IllegalStateException("已点建造，等你核实结果，不会重试");
        record("普通建造 1 艘，图纸余 "+receipt[0]+"，快建和钻石未变");
        inspection.leaveYard();
    }
}
