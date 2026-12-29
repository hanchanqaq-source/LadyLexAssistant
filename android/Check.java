package io.ladylex.assistant;

import android.app.Instrumentation;
import android.app.Activity;
import android.graphics.*;
import android.os.Bundle;
import android.webkit.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;
import org.json.JSONArray;
import java.util.Arrays;
import java.util.Collections;

/** Synthetic tests run without an activity, accessibility service or connection to a game. */
public final class Check extends Instrumentation {
    public static final class Mock {
        @JavascriptInterface public String mode(){return "linked";}
        @JavascriptInterface public boolean connected(){return false;}
    }
    static void hit(JSONObject p,String t,int x,int y)throws Exception{
        p.getJSONArray("lines").put(new JSONObject().put("text",t).put("score",.98)
            .put("box",new org.json.JSONArray(new int[]{x,y,68,32})));
    }
    private void checkPracticeChange(JSONObject args,DailyPage sub,DailyPage surface)throws Exception{
        android.content.SharedPreferences db=getTargetContext().getSharedPreferences("synthetic-practice",0);
        if(!db.edit().clear().commit())throw new AssertionError("prepare synthetic practice");
        class Trial implements Vision.Device{
            int moves,reads;
            public boolean live(){return true;}
            public Bitmap frame(){throw new AssertionError("use only fixture pages");}
            public void stage(String label){}
            public boolean move(int x,int y,int u,int v,int duration){
                if(++moves!=1||x!=1360||y!=789||u!=x||v!=y||duration!=0||
                   !db.getBoolean("pending",false)||db.getInt("left",-1)!=1||db.getInt("rows",0)!=8)
                    throw new AssertionError("change must be booked before the only gesture");
                return true;
            }
            DailyPage read(){
                if(moves!=1||++reads>2)throw new AssertionError("new pair only");
                return surface;
            }
        }
        Trial trial=new Trial();
        DailyRules selected=new DailyRules(new JSONObject(args.toString()).put("refreshSubs",true));
        Arena active=new Arena(null,null,trial,selected,db);
        Arena direct=new Arena(null,null,trial,new DailyRules(args),db);
        if(direct.replaceSub(4,true,sub,sub,trial::read)!=null||
           active.replaceSub(4,false,sub,sub,trial::read)!=null||trial.moves!=0)
            throw new AssertionError("unselected or unproven position");
        long now=System.currentTimeMillis();
        if(!PracticeRefresh.inWindow(PracticeRefresh.period(now),now+7000))return;
        if(active.replaceSub(1,true,sub,sub,trial::read)!=null||trial.moves!=0)
            throw new AssertionError("never change the first slot");
        DailyPage[] pair=active.replaceSub(4,true,sub,sub,trial::read);
        if(pair==null||pair[0]!=surface||pair[1]!=surface||trial.reads!=2||trial.moves!=1||
           !Arena.skip(pair[0],pair[1],true).isEmpty()||db.getBoolean("pending",true))
            throw new AssertionError("changed roster must be checked twice");
        Arena restarted=new Arena(null,null,trial,selected,db);
        if(restarted.replaceSub(4,true,sub,sub,trial::read)!=null||trial.moves!=1||
                !restarted.changes.get(0).endsWith("此位已换过"))
            throw new AssertionError("restart must preserve row budget");
        Trial stalled=new Trial();
        if(!db.edit().clear().commit())throw new AssertionError("prepare stalled practice");
        try{
            new Arena(null,null,stalled,selected,db).replaceSub(4,true,sub,sub,()->sub);
            throw new AssertionError("old opponent must never be challenged after an uncertain change");
        }catch(IllegalStateException expected){
            if(!expected.getMessage().contains("次数减少")||!db.getBoolean("pending",false)||stalled.moves!=1)throw expected;
        }
        if(new Arena(null,null,stalled,selected,db).replaceSub(3,true,sub,sub,stalled::read)!=null||stalled.moves!=1)
            throw new AssertionError("uncertain result must not be retried in another slot");
    }
    private void checkPracticeList()throws Exception{
        JSONObject matches=new JSONObject("{width:1920,height:1080,lines:[]}");
        int j=0;
        for(String tab:new String[]{"出征","演习","远征","战役","决战"})hit(matches,tab,300+248*j++,20);
        hit(matches,"挑战结果:A",1522,194);hit(matches,"挑战结果：B",1524,418);
        hit(matches,"挑战",1566,633);hit(matches,"挑战",1568,857);
        DailyPage p=new DailyPage(matches);
        if(!Daily.opponents(p)||!Arena.challengers(p).equals(Arrays.asList(633,857)))
            throw new AssertionError("completed practice results are not buttons");
        for(String other:new String[]{"刷新","挑战结果:S","购买","挑战","对手舰队详情","取消"}){
            JSONObject shadow=new JSONObject(matches.toString());hit(shadow,other,1550,638);
            if(!Arena.challengers(new DailyPage(shadow)).isEmpty())throw new AssertionError("overlap "+other);
        }
        JSONObject missing=new JSONObject(matches.toString());
        missing.getJSONArray("lines").getJSONObject(5).put("text","挑战结果:未知");
        missing.getJSONArray("lines").getJSONObject(6).put("score",.55);
        if(Daily.opponents(new DailyPage(missing)))throw new AssertionError("unknown grades");
        for(int i=7;i<9;i++)matches.getJSONArray("lines").getJSONObject(i).put("text","挑战结果:S");
        if(!Daily.opponents(new DailyPage(matches))||!Arena.challengers(new DailyPage(matches)).isEmpty())
            throw new AssertionError("no remaining practice in the first four");
        if(Arena.rowNumber(193,false)!=1||Arena.rowNumber(859,false)!=4||
            Arena.rowNumber(415,true)!=3||Arena.rowNumber(861,true)!=5)
            throw new AssertionError("bottom practice list has its own offset");
        for(int width:new int[]{1280,1920}){
            Bitmap bitmap=Bitmap.createBitmap(width,width*9/16,Bitmap.Config.ARGB_8888);
            Canvas canvas=new Canvas(bitmap);canvas.scale(width/1920f,width/1920f);
            Paint pen=new Paint();pen.setColor(Color.WHITE);
            try{
                if(Arena.thumb(bitmap)!=0)throw new AssertionError("no scrollbar");
                canvas.drawRect(1864,102,1870,832,pen);
                if(Arena.thumb(bitmap)!=1)throw new AssertionError("top of practice list");
                canvas.drawRect(1864,828,1870,956,pen);
                if(Arena.thumb(bitmap)!=0)throw new AssertionError("full or ambiguous scrollbar");
                bitmap.eraseColor(Color.BLACK);canvas.drawRect(1864,236,1870,940,pen);
                if(Arena.thumb(bitmap)!=2)throw new AssertionError("end of practice list");
            }finally{bitmap.recycle();}
        }
    }
    private void checkTaskReceipt()throws Exception{
        JSONObject receipt=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(receipt,"获得>>",578,273);
        receipt.getJSONArray("lines").getJSONObject(0).put("score",.79);
        int j=0;
        for(String label:new String[]{"燃料","弹药","钢材","铝材"}){
            hit(receipt,label,646+164*j,507);hit(receipt,"15",700+164*j,468);j++;
        }
        hit(receipt,"确认",912,590);
        DailyPage pay=new DailyPage(receipt);
        if(pay.receipt("获得")!=null)throw new AssertionError("non-task reward");
        j=0;
        for(String tab:new String[]{"全部","主线","日常","周常","限时"})hit(receipt,tab,300+248*j++,20);
        hit(receipt,"任务目标:完成3次远征",492,222);
        pay=new DailyPage(receipt);
        if(pay.receipt(null)!=null||pay.receipt("获得钻石")!=null||pay.receipt("获得")==null)
            throw new AssertionError("isolate title from arrows");
        JSONObject changed=new JSONObject(receipt.toString());
        changed.getJSONArray("lines").getJSONObject(2).put("text","17");
        if(pay.receipt("获得").equals(new DailyPage(changed).receipt("获得")))throw new AssertionError("reward changed");
        changed.getJSONArray("lines").getJSONObject(2).put("score",.60);
        if(new DailyPage(changed).receipt("获得")!=null)throw new AssertionError("unconfirmed amount");
        for(String danger:new String[]{"确认","取消","购买","是否","需要消耗","确定","领取需要钻石","邮件","重连","选择奖励"}){
            JSONObject blocked=new JSONObject(receipt.toString());
            hit(blocked,danger,1200,597);
            if(new DailyPage(blocked).receipt("获得")!=null)throw new AssertionError("unsafe receipt "+danger);
        }
        JSONObject torch=new JSONObject(receipt.toString());
        JSONArray rewards=torch.getJSONArray("lines");
        for(int k=0;k<4;k++)rewards.remove(5);
        rewards.getJSONObject(2).put("text","100");
        rewards.getJSONObject(4).put("text","100");
        hit(torch,"快速建造工具",930,507);
        JSONObject banner=rewards.getJSONObject(rewards.length()-1);
        if(new DailyPage(torch).receipt("获得")!=null)throw new AssertionError("reward requires torch image");
        for(String label:new String[]{"快速建造工具","快速建造","速建造工具","建造工"}){
            banner.put("text",label);
            if(!"build-tool/100/100".equals(new DailyPage(torch).receipt("获得",false,true)))
                throw new AssertionError("torch reward label scroll");
        }
        for(String label:new String[]{"立即建造","快速建造费用","使用快速建造工具","快速修理工具","建造"}){
            banner.put("text",label);
            if(new DailyPage(torch).receipt("获得",false,true)!=null)
                throw new AssertionError("not a verified build-tool reward");
        }
        banner.put("text","快速建造工具");
        rewards.getJSONObject(4).put("text","150");
        if(new DailyPage(torch).receipt("获得",false,true)!=null)throw new AssertionError("unexpected ammo");
        rewards.getJSONObject(4).put("text","100");
        JSONObject wrench=new JSONObject(torch.toString());
        JSONArray singleTools=wrench.getJSONArray("lines");
        singleTools.getJSONObject(3).put("text","钢材");
        JSONObject plan=new JSONObject(wrench.toString());
        JSONArray planRows=plan.getJSONArray("lines");
        planRows.getJSONObject(2).put("text","200");
        planRows.getJSONObject(planRows.length()-1).put("text","装备蓝图")
            .put("box",new JSONArray(new int[]{950,508,114,35}));
        DailyPage planPage=new DailyPage(plan);
        if(!"equipment-plan/200/100".equals(planPage.receipt("获得",false,false,true))||
            planPage.receipt("获得")!=null||planPage.receipt("获得",true,false,true)!=null||
            planPage.receipt("获得",false,true,true)!=null||planPage.receipt("使用",false,false,true)!=null)
            throw new AssertionError("exact equipment plan receipt requires a blue print");
        for(String symbol:new String[]{"1","装备蓝图","确认","消耗","使用","确定","购买","邮件","取消","选择奖励"}){
            JSONObject extra=new JSONObject(plan.toString());
            hit(extra,symbol,1024,467);
            if(new DailyPage(extra).receipt("获得",false,false,true)!=null)
                throw new AssertionError("unexpected item on blueprint receipt");
        }
        for(int k:new int[]{1,2,3,4,planRows.length()-1}){
            JSONObject wrong=new JSONObject(plan.toString());
            wrong.getJSONArray("lines").getJSONObject(k).put("text",k%2==0?"300":"舰船蓝图");
            if(new DailyPage(wrong).receipt("获得",false,false,true)!=null)
                throw new AssertionError("mismatched equipment plan receipt");
        }
        JSONObject rolling=singleTools.getJSONObject(singleTools.length()-1);
        for(String label:new String[]{"修理工具","快速修理工具","速修理","快速修理","修理工"}){
            rolling.put("text",label);
            DailyPage single=new DailyPage(wrench);
            if(!"repair-tool/100/100".equals(single.receipt("获得",true))||
                single.receipt("获得",false,true)!=null||single.receipt("获得")!=null||
                single.receipt("获得",true,true)!=null||single.receipt("使用",true)!=null)
                throw new AssertionError("one green repair tool with fuel and steel");
        }
        for(String label:new String[]{"修理","工具","购买修理工具","使用快速修理工具","快速建造工具","速修理费用"}){
            rolling.put("text",label);
            if(new DailyPage(wrench).receipt("获得",true)!=null)throw new AssertionError("unsafe repair label");
        }
        rolling.put("text","修理工具");
        singleTools.getJSONObject(4).put("text","90");
        if(new DailyPage(wrench).receipt("获得",true)!=null)throw new AssertionError("wrong amount of steel");
        singleTools.getJSONObject(4).put("text","100");
        hit(wrench,"1",1028,468);
        if(new DailyPage(wrench).receipt("获得",true)!=null)throw new AssertionError("unverified green stack");
        hit(torch,"10",1027,461);
        if(new DailyPage(torch).receipt("获得",false,true)!=null)throw new AssertionError("unexpected stacked tool");
        JSONObject bonus=new JSONObject(receipt.toString());
        JSONArray lines=bonus.getJSONArray("lines");
        for(int k=0;k<8;k++)lines.remove(1);
        hit(bonus,"钢材",646,508);hit(bonus,"铝材",808,506);
        hit(bonus,"2026",660,464);hit(bonus,"2026",824,464);hit(bonus,"25",1028,464);
        hit(bonus,"快速修理工具",926,508);
        if(new DailyPage(bonus).receipt("获得")!=null||new DailyPage(bonus).receipt("获得",true)==null)
            throw new AssertionError("requires verified repair tool icon");
        lines.getJSONObject(lines.length()-1).put("text","具");
        if(new DailyPage(bonus).receipt("获得",true)==null)throw new AssertionError("scrolling item name");
        lines.getJSONObject(lines.length()-2).put("text","26");
        if(new DailyPage(bonus).receipt("获得",true)!=null)throw new AssertionError("unexpected amount");
        lines.getJSONObject(lines.length()-2).put("text","25");
        hit(bonus,"使用快速修理工具",971,511);
        if(new DailyPage(bonus).receipt("获得",true)!=null)throw new AssertionError("spending vs receipt");
        Bitmap tool=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Canvas canvas=new Canvas(tool);Paint fill=new Paint();
            fill.setColor(Color.rgb(99,180,110));canvas.drawRect(999,440,1034,463,fill);
            if(DailyPage.repairIcon(tool))throw new AssertionError("green alone");
            fill.setColor(Color.rgb(253,200,100));canvas.drawRect(1037,364,1058,384,fill);
            fill.setColor(Color.rgb(184,191,190));canvas.drawRect(1001,418,1024,437,fill);
            if(!DailyPage.repairIcon(tool)||DailyPage.buildIcon(tool))throw new AssertionError("repair item pixels");
            fill.setColor(Color.rgb(210,80,74));canvas.drawRect(998,435,1018,466,fill);
            if(DailyPage.buildIcon(tool))throw new AssertionError("red alone");
            fill.setColor(Color.rgb(140,141,139));canvas.drawRect(971,386,987,402,fill);
            if(!DailyPage.buildIcon(tool)||DailyPage.repairIcon(tool))throw new AssertionError("torch and metal nozzle");
            if(DailyPage.planIcon(tool))throw new AssertionError("torch is not a blueprint");
            fill.setColor(Color.rgb(20,143,214));canvas.drawRect(976,423,1029,459,fill);
            if(DailyPage.planIcon(tool))throw new AssertionError("blue without caliper");
            fill.setColor(Color.rgb(141,142,140));canvas.drawRect(1028,411,1041,424,fill);
            if(!DailyPage.planIcon(tool)||DailyPage.buildIcon(tool)||DailyPage.repairIcon(tool))
                throw new AssertionError("equipment plan icon");
        }finally{tool.recycle();}
        JSONObject split=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(split,"击退敌军舰队",496,690);hit(split,"任务目标:舰队出征，获得",498,772);
        hit(split,"任务完成度：",1478,704);hit(split,"0％",1652,700);
        DailyRules.Goals part=new DailyRules.Goals();part.add(split);
        if(!part.unseen("first"))throw new AssertionError("partial target");
        hit(split,"一次胜利",784,772);part.add(split);
        if(part.due("first")!=1)throw new AssertionError("split title");
        hit(split,"一次胜利",804,778);part=new DailyRules.Goals();part.add(split);
        if(!part.unseen("first"))throw new AssertionError("conflicting title");
    }
    private void checkChart(Vision mapReader)throws Exception{
        JSONObject detail=new JSONObject("{width:1920,height:1080,lines:[]}");
        for(int j=0;j<6;j++){
            hit(detail,"24/40",96+223*j,730);hit(detail,"30/50",96+223*j,668);
            hit(detail,"测试"+j,150+223*j,599);
        }
        for(int j=0;j<4;j++)hit(detail,(j+1)+"队",178+236*j,146);
        hit(detail,"快速补给",508,823);hit(detail,"快速修理",758,823);hit(detail,"出征准备",162,29);
        hit(detail,"综合战力",256,821);hit(detail,"装备预览",1010,823);hit(detail,"开始出征",1580,978);
        hit(detail,"补给消耗:",1482,182);hit(detail,"全部补给",1558,708);
        hit(detail,"燃料",1520,268);hit(detail,"弹药",1482,361);hit(detail,"铝材",1516,462);
        hit(detail,"96！",1568,313);hit(detail,"42000",1666,317);hit(detail,"120|50.6K",1568,412);
        hit(detail,"014300",1598,504);
        int[] costs=Provision.cost(new DailyPage(detail),null);
        if(!Arrays.equals(costs,new int[]{96,120,0}))throw new AssertionError("supply costs");
        JSONObject airBill=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(airBill,"75/90",380,482);hit(airBill,"83/87",534,478);hit(airBill,"83/86",818,480);
        hit(airBill,"312|78000",1568,508);
        if(!Provision.largeAirBill(new DailyPage(airBill),312,14)||
            Provision.largeAirBill(new DailyPage(airBill),312,6)||
            Provision.largeAirBill(new DailyPage(airBill),313,14))throw new AssertionError("aircraft quote evidence");
        JSONObject duplicatePrice=new JSONObject(airBill.toString());
        duplicatePrice.getJSONArray("lines").getJSONObject(3).put("text","??");
        hit(duplicatePrice,"312|78000",1573,510);
        if(Provision.largeAirBill(new DailyPage(duplicatePrice),312,14))throw new AssertionError("ambiguous quote");
        airBill.getJSONArray("lines").getJSONObject(3).put("text","312|61899");
        if(Provision.largeAirBill(new DailyPage(airBill),312,14))throw new AssertionError("aircraft reserve");
        if(!Provision.largeAirBill(new DailyPage(airBill),312,14,true))
            throw new AssertionError("opt-in larger aircraft replacement");
        airBill.getJSONArray("lines").getJSONObject(3).put("text","312|31199");
        if(Provision.largeAirBill(new DailyPage(airBill),312,14,true))
            throw new AssertionError("aircraft inventory hard floor");
        airBill.getJSONArray("lines").getJSONObject(3).put("text","312|31200");
        if(!Provision.largeAirBill(new DailyPage(airBill),312,14,true)||
            Provision.largeAirBill(new DailyPage(airBill),312,6,true))
            throw new AssertionError("exact one percent still needs two-way slot evidence");
        airBill.getJSONArray("lines").getJSONObject(3).put("text","312|78000");
        airBill.getJSONArray("lines").getJSONObject(0).put("text","90/90");
        if(Provision.largeAirBill(new DailyPage(airBill),312,14))throw new AssertionError("too few missing aircraft");
        airBill.getJSONArray("lines").getJSONObject(0).put("text","75/90");
        hit(airBill,"75/90",372,480);
        if(Provision.largeAirBill(new DailyPage(airBill),312,14))throw new AssertionError("repeated aircraft slot");
        detail.getJSONArray("lines").getJSONObject(1).put("text","20/50");
        if(Provision.cost(new DailyPage(detail),null)!=null)throw new AssertionError("wrong ammo total");
        detail.getJSONArray("lines").getJSONObject(1).put("text","30/50");
        hit(detail,"钻石",760,512);
        if(Provision.cost(new DailyPage(detail),null)!=null||Provision.shown(new DailyPage(detail)))throw new AssertionError("premium");
        android.content.SharedPreferences repairs=getTargetContext().getSharedPreferences("test-repairs",0);
        repairs.edit().clear().commit();
        RepairLedger book=new RepairLedger(repairs);
        if(book.available(10,0,0)!=0||book.available(10,5,8)!=2||book.available(10,501,0)!=0)
            throw new AssertionError("repair limits");
        if(book.hold(18,3,0,30,30,false,true)||book.hold(18,3,0,71,30,true,true)||
            book.hold(18,3,0,71,30,false,false))throw new AssertionError("natural or substitute first");
        if(!book.hold(18,3,0,71,30,false,true))throw new AssertionError("reserve one");
        book=new RepairLedger(repairs);
        if(book.available(88,3,0)!=0||book.receipt(18,18)||book.receipt(17,18)||book.receipt(16,16))
            throw new AssertionError("ambiguous receipt after restart");
        if(!book.receipt(17,17)||book.available(22,3,0)!=2||book.available(17,1,0)!=0)throw new AssertionError("cumulative count");
        repairs.edit().putInt("spent",499).commit();
        if(!book.hold(800,500,0,31,30,false,true)||!book.receipt(799,799)||new RepairLedger(repairs).available(999,500,0)!=0)
            throw new AssertionError("hard cap and replenishment");
        KitEvidence kit=new KitEvidence(getTargetContext());
        JSONArray escortKit=new JSONArray("['四联533毫米鱼雷','改良型声纳']");
        if(!kit.escort("驱逐",escortKit)||!kit.escort("轻巡",new JSONArray("['刺猬弹深弹投射器','改良型声纳']"))||
           kit.escort("战列",escortKit)||kit.escort("驱逐",new JSONArray("['四联533毫米鱼雷','四联533毫米鱼雷']")))
            throw new AssertionError("only a fitted escort can fill the anti-submarine role");
        for(String code:new String[]{"2-6","7-4","7-5"})
            if(!KitEvidence.needsEscort(code))throw new AssertionError("route without escort");
        if(KitEvidence.needsEscort("2-5"))throw new AssertionError("unexpected route change");
        JSONObject first=new JSONObject("{on:true,caption:'队）B-',stats:['轰炸+20']}");
        JSONObject second=new JSONObject("{on:true,caption:'B-25（',stats:['轰炸+20']}");
        JSONArray reads=new JSONArray().put(new JSONArray().put(first)).put(new JSONArray().put(second));
        if(!kit.supports("B-25（杜立特队）",reads,0)||kit.supports("烈风",reads,0))throw new AssertionError("matched kit");
        second.put("stats",new JSONArray("['轰炸+19']"));
        if(kit.supports("B-25（杜立特队）",reads,0))throw new AssertionError("contradictory kit");
        first.put("caption","海毒牙").put("stats",new JSONArray());
        second.put("caption","海毒牙").put("stats",new JSONArray());
        if(!kit.supports("海毒牙",reads,0))throw new AssertionError("full captions");
        second.put("on",false);
        if(kit.supports("海毒牙",reads,0))throw new AssertionError("uncertain occupancy");
        int[] full={51,79,74,91,126,33},now=full.clone();
        if(!SeaBattle.healthy(now,full))throw new AssertionError("healthy ships");
        if(!SeaBattle.tripLog(3,1).contains("3 场")||!SeaBattle.tripLog(3,1).contains("受损")||
           SeaBattle.tripLog(0,0).contains("场")||SeaBattle.tripLog(4,0).contains("胜")||
           !SeaBattle.tripLog(1,4).contains("中断"))throw new AssertionError("sortie result summary");
        for(int i=0;i<6;i++){
            for(int hp:new int[]{-1,0,1,full[i]/2,full[i]+1}){
                now[i]=hp;
                if(SeaBattle.healthy(now,full))throw new AssertionError("unsafe next node");
            }
            now[i]=full[i];
        }
        if(SeaBattle.healthy(new int[5],full)||SeaBattle.healthy(null,full))throw new AssertionError("missing HP");
        if(!SeaBattle.may("sailing","scout")||!SeaBattle.may("fight","report")||
            SeaBattle.may("exp","scout")||SeaBattle.may("return","formation")||
            SeaBattle.may("formation","formation")||SeaBattle.may("sailing","advance")||
            SeaBattle.may("fight","fight")||SeaBattle.may("scout","scout"))throw new AssertionError("transition guard");
        JSONObject question=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(question,"2-5|深海前哨核心地区",838,35);hit(question,"舰队补给:",554,442);
        hit(question,"前进",618,675);hit(question,"回港",1216,678);
        hit(question,"弹药",736,516);hit(question,"燃料",740,579);
        hit(question,"80.0%",1170,520);hit(question,"80.0%",1168,583);
        if(!SeaBattle.decision(new DailyPage(question),"2-5")||SeaBattle.decision(new DailyPage(question),"2-6")||
            SeaBattle.healthy(null,new int[]{40,40,50,50,50,50}))throw new AssertionError("supply is not HP");
        hit(question,"使用道具",720,650);
        if(SeaBattle.decision(new DailyPage(question),"2-5"))throw new AssertionError("blocked choice");
        JSONObject reward=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(reward,"测试舰",1384,217);hit(reward,"驱逐舰",1552,200);
        hit(reward,"★★★★",1585,155);
        if(SeaBattle.arrival(new DailyPage(reward))!=null)throw new AssertionError("incomplete reward");
        hit(reward,"舰船出现时显示文本的区域。",395,853);
        if(SeaBattle.arrival(new DailyPage(reward))==null)throw new AssertionError("new arrival");
        Bitmap banner=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        banner.eraseColor(Color.rgb(21,33,55));
        if(SeaBattle.rewardShape(banner))throw new AssertionError("no stars");
        Canvas paintBanner=new Canvas(banner);
        Paint ink=new Paint();ink.setColor(Color.rgb(235,192,95));
        for(int k=0;k<2;k++)paintBanner.drawRect(1501+57*k,317-25*k,1531+57*k,347-25*k,ink);
        ink.setColor(Color.rgb(38,96,172));
        paintBanner.drawRect(460,1011,1520,1038,ink);
        if(!SeaBattle.rewardShape(banner))throw new AssertionError("diagonal reward and text border");
        reward.getJSONArray("lines").remove(2);
        if(SeaBattle.arrival(new DailyPage(reward),true)==null)throw new AssertionError("star OCR not needed");
        banner.recycle();
        hit(reward,"解除锁定",1230,809);
        if(SeaBattle.arrival(new DailyPage(reward),true)!=null)throw new AssertionError("reward lock prompt");
        JSONObject dry=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(dry,"舰队中有舰船燃料耗尽",930,397);hit(dry,"舰队无法继续前进",1198,518);hit(dry,"回港",1362,637);
        if(!SeaBattle.exhausted(new DailyPage(dry),5)||SeaBattle.exhausted(new DailyPage(dry),0)||
            !SeaBattle.may("drop","forced")||!SeaBattle.may("exp","forced")||SeaBattle.may("fight","forced"))
            throw new AssertionError("exhausted return only");
        if(SeaBattle.may("return","forced")||!SeaBattle.finishReturn("return",6,true,true,"forced")||
           SeaBattle.finishReturn("return",1,true,true,"forced")||SeaBattle.finishReturn("return",6,true,false,"forced")||
           SeaBattle.finishReturn("return",6,true,true,"scout")||SeaBattle.finishReturn("return",6,false,true,"forced"))
            throw new AssertionError("only a resumed forced port page can be reconfirmed");
        JSONObject dark=new JSONObject(dry.toString());
        dark.getJSONArray("lines").remove(0);
        if(SeaBattle.exhausted(new DailyPage(dark),5)||!SeaBattle.dryMatch(new DailyPage(dark),true,1)||
           SeaBattle.dryMatch(new DailyPage(dark),true,2)||SeaBattle.dryMatch(new DailyPage(dark),false,7))
            throw new AssertionError("dim warning needs exact local title");
        hit(dry,"前进",614,642);
        if(SeaBattle.dryMatch(new DailyPage(dry),true,7))throw new AssertionError("ambiguous local evidence");
        if(SeaBattle.exhausted(new DailyPage(dry),5))throw new AssertionError("action on ambiguous return");
        dry.getJSONArray("lines").getJSONObject(3).put("text","购买燃料");
        if(SeaBattle.exhausted(new DailyPage(dry),5))throw new AssertionError("fuel purchase");
        JSONObject contact=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(contact,"敌方-复纵",88,63);hit(contact,"2-5|深海前哨核心地区",838,33);
        hit(contact,"开始战斗",1636,972);hit(contact,"撤退",1356,970);
        for(int i=0;i<6;i++)hit(contact,"轻巡",74+568*(i%2),308+178*(i/2));
        if(!SeaBattle.encounter(new DailyPage(contact),"2-5")||SeaBattle.encounter(new DailyPage(contact),"2-4"))
            throw new AssertionError("normal sea contact");
        if(SeaBattle.seesSub(new DailyPage(contact),"2-5"))throw new AssertionError("false sub");
        JSONObject evade=new JSONObject(contact.toString());
        hit(evade,"战术迂回",827,973);
        DailyPage canEvade=new DailyPage(evade);
        if(SeaBattle.detour(canEvade,"2-5",2,0)==null||SeaBattle.detour(canEvade,"2-4",2,0)!=null||
           SeaBattle.detour(canEvade,"2-5",2,3)!=null||SeaBattle.detour(canEvade,"2-5",4,1)!=null||
           SeaBattle.detour(canEvade,"2-5",6,0)!=null||
           SeaBattle.detour(new DailyPage(contact),"2-5",2,0)!=null||
           !SeaBattle.may("detour","scout")||!SeaBattle.may("detour","formation")||
           SeaBattle.may("detour","report")||SeaBattle.may("detour","choice"))
            throw new AssertionError("detour guard and mandatory next screen");
        if(SeaBattle.changedEnemy("ABC__A","A_C_CA")||SeaBattle.changedEnemy("ABC__A","ABC__A")||
           !SeaBattle.changedEnemy("ABC__A","BBC__A")||SeaBattle.depleted(4,1)||!SeaBattle.depleted(4,2))
            throw new AssertionError("detour requires different positive evidence");
        JSONObject north=new JSONObject(evade.toString());
        JSONArray northRows=north.getJSONArray("lines");
        northRows.getJSONObject(1).put("text","2-6|深海前哨北方地区");
        if(SeaBattle.detour(new DailyPage(north),"2-6",1,0)!=null)
            throw new AssertionError("wrong northern enemy");
        for(String[] group:new String[][]{
                {"战巡","战列","重巡","重巡","轻巡","驱逐"},
                {"战巡","战列","轻巡","轻巡","驱逐","驱逐"},
                {"战巡","战列","轻母","轻母","轻母","驱逐"}}){
            for(int i=0;i<6;i++)northRows.getJSONObject(i+4).put("text",group[i]);
            DailyPage page26=new DailyPage(north);
            if(SeaBattle.detour(page26,"2-6",1,0)==null||SeaBattle.detour(page26,"2-6",1,1)!=null||
               SeaBattle.detour(page26,"2-6",0,0)!=null||SeaBattle.detour(page26,"2-6",4,0)!=null||
               SeaBattle.detour(page26,"2-5",2,0)!=null||SeaBattle.detour(page26,"7-4",1,0)!=null)
                throw new AssertionError("2-6 detour requires matching contact, route and remaining attempt");
        JSONObject barrier=new JSONObject(north.toString());
        JSONArray axis=barrier.getJSONArray("lines");
        axis.getJSONObject(1).put("text","7-5|百慕大三角防波堤");
        if(SeaBattle.detour(new DailyPage(barrier),"7-5",3,0)!=null)throw new AssertionError("unrelated fleet");
        for(String composition:new String[]{"战列 战列 战列 战列 航母 战列","航母 战列 战列 重巡 轻巡 驱逐","战列 战列 战列 战列 潜艇 潜艇"}){
            String[] list=composition.split(" ");
            for(int i=0;i<6;i++)axis.getJSONObject(i+4).put("text",list[i]);
            DailyPage approved=new DailyPage(barrier);
            if(SeaBattle.detour(approved,"7-5",3,0)==null||SeaBattle.detour(approved,"7-5",0,0)!=null||
               SeaBattle.detour(approved,"7-5",3,1)!=null||SeaBattle.detour(approved,"7-4",3,0)!=null)
                throw new AssertionError("J or O only once in 7-5");
        }
        }
        // Two early fights on the central route precede the D/H/K turns.
        // An unreadable fourth ship cannot by itself prove a new contact.
        if(!SeaBattle.moved25("2-5",2,1,"EEC_BA","EECBBA",'H')||
            !SeaBattle.moved25("2-5",2,1,"_E_BBA","_ECBBA",'H')||
            SeaBattle.moved25("2-5",2,1,"_E_BBA","_ECBBA",'?')||
            !SeaBattle.moved25("2-5",2,2,"EE__BA","EEEDBA",'K')||
            SeaBattle.moved25("2-5",2,1,"EEC_BA","EECBBA",'?')||
            SeaBattle.moved25("2-6",2,1,"EEC_BA","EECBBA",'H')||
            SeaBattle.moved25("2-5",3,1,"EEC_BA","EECBBA",'H')||
            SeaBattle.moved25("2-5",2,2,"EEC_BA","EECBBA",'H')||
            SeaBattle.moved25("2-5",2,1,"EECBBA","EECBBA",'H')||
            SeaBattle.moved25("2-5",2,1,"______","EECBBA",'H')||
            SeaBattle.moved25("2-5",2,1,"EEC_BA","EEEEEE",'H')||
            SeaBattle.moved25("2-5",2,1,"EEC_BA","EE__BA",'K'))
            throw new AssertionError("detour node evidence must agree with the route");
        Bitmap routeImage=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Canvas chart=new Canvas(routeImage);
            Paint mark=new Paint();
            if(SeaBattle.node25(routeImage)!='?')throw new AssertionError("missing location");
            mark.setColor(Color.rgb(60,7,9));chart.drawRect(856,624,1005,657,mark);
            if(SeaBattle.node25(routeImage)!='?')throw new AssertionError("inactive red circle");
            mark.setColor(Color.rgb(88,48,25));chart.drawRect(866,632,910,658,mark);
            if(SeaBattle.node25(routeImage)!='H')throw new AssertionError("fleet marker at H");
            mark.setColor(Color.rgb(60,7,9));chart.drawRect(1142,533,1289,565,mark);
            mark.setColor(Color.rgb(88,48,25));chart.drawRect(1157,541,1202,564,mark);
            if(SeaBattle.node25(routeImage)!='?')throw new AssertionError("two fleet markers");
        }finally{routeImage.recycle();}
        hit(evade,"购买",900,431);
        if(SeaBattle.detour(new DailyPage(evade),"2-5",2,0)!=null)throw new AssertionError("detour dialog");
        evade.getJSONArray("lines").remove(evade.getJSONArray("lines").length()-1);
        hit(evade,"战术迂回",916,988);
        if(SeaBattle.detour(new DailyPage(evade),"2-5",2,0)!=null)throw new AssertionError("duplicate detour");
        hit(contact,"潜艇",1181,144);
        if(SeaBattle.seesSub(new DailyPage(contact),"2-5"))throw new AssertionError("off-grid sub");
        contact.getJSONArray("lines").getJSONObject(contact.getJSONArray("lines").length()-2).put("text","潜艇");
        if(!SeaBattle.seesSub(new DailyPage(contact),"2-5")||SeaBattle.seesSub(new DailyPage(contact),"2-4"))
            throw new AssertionError("enemy sub on wrong sea");
        hit(contact,"大破进击",852,664);
        if(SeaBattle.encounter(new DailyPage(contact),"2-5"))throw new AssertionError("unsafe encounter");
        JSONObject m=new JSONObject("{width:1920,height:1080,lines:[]}");
        for(int i=0;i<5;i++)hit(m,new String[]{"出征","演习","远征","战役","决战"}[i],302+248*i,21);
        hit(m,"第一章",124,446);hit(m,"第二章",86,565);hit(m,"第三章",124,700);
        hit(m,"2-5/深海前哨核心地区",1392,188);hit(m,"显示",1688,915);
        hit(m,"血条清空后仍需击沉BOSS才能通关",48,986);
        Chart c=Chart.parse(new DailyPage(m));
        if(c==null||!c.code.equals("2-5")||!c.open()||c.cleared||c.chapter(1)==null||c.chapter(3)==null||
           c.chapter(2)!=null||c.chapter(4)!=null)throw new AssertionError("navigation");
        for(String separator:new String[]{"/","／","|","","-","//"}){
            JSONObject variant=new JSONObject(m.toString());
            variant.getJSONArray("lines").getJSONObject(8).put("text","2-6"+separator+"深海前哨北方地区");
            Chart northChart=Chart.parse(new DailyPage(variant));
            boolean accepted=separator.matches("[/／|]?");
            if(accepted!=(northChart!=null)||accepted&&(!"2-6".equals(northChart.code)||northChart.cleared))
                throw new AssertionError("chart title separator");
        }
        JSONObject secondMap=new JSONObject(m.toString());
        hit(secondMap,"2-6深海前哨北方地区",1390,211);
        if(Chart.parse(new DailyPage(secondMap))!=null)throw new AssertionError("two map names");
        JSONObject misleading=new JSONObject(m.toString());
        hit(misleading,"通关2-4深海扶桑基地",964,520);
        if(Chart.parse(new DailyPage(misleading))!=null)throw new AssertionError("lock under open chart");
        JSONObject missing=new JSONObject(m.toString());
        missing.getJSONArray("lines").getJSONObject(8).put("text","2-5/未核对");
        if(Chart.parse(new DailyPage(missing))!=null)throw new AssertionError("title mismatch");
        JSONObject lock=new JSONObject(m.toString());
        lock.getJSONArray("lines").remove(9);
        if(Chart.parse(new DailyPage(lock))!=null||!Chart.canReadDisplay(new DailyPage(lock)))
            throw new AssertionError("missing map control cannot be assumed");
        Bitmap tileMap=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Canvas surface=new Canvas(tileMap);
            Paint titleText=new Paint(Paint.ANTI_ALIAS_FLAG);
            titleText.setColor(Color.WHITE);titleText.setTextSize(34);
            for(String label:new String[]{"隐藏","显示"}){
                surface.drawColor(Color.rgb(26,52,69));surface.drawText(label,1691,947,titleText);
                JSONObject onMap=new JSONObject(lock.toString());
                Chart.refine(mapReader,tileMap,onMap);
                if((Chart.parse(new DailyPage(onMap))!=null)!=label.equals("显示"))
                    throw new AssertionError("wrong display crop: "+label);
            }
        }finally{tileMap.recycle();}
        Bitmap amounts=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Canvas surface=new Canvas(amounts);
            Paint digits=new Paint(Paint.ANTI_ALIAS_FLAG);
            digits.setTextSize(32);digits.setTypeface(Typeface.DEFAULT_BOLD);
            for(String s:new String[]{"58432","58.4K","00788","8264","123456"}){
                surface.drawColor(Color.rgb(22,38,65));
                digits.setColor(Color.WHITE);
                surface.drawText("360 /",1570,540,digits);
                surface.drawText(s,1676,540,digits);
                if(Provision.blueStock(mapReader,amounts)!=-1)throw new AssertionError("white cost treated as balance");
                digits.setColor(Color.rgb(32,148,222));
                surface.drawText(s,1676,540,digits);
                int expected=s.matches("[1-9][0-9]{3,5}")?Integer.parseInt(s):-1;
                if(Provision.blueStock(mapReader,amounts)!=expected)throw new AssertionError("blue stock "+s);
            }
        }finally{amounts.recycle();}
        JSONObject hiddenCaption=new JSONObject(lock.toString());
        hit(hiddenCaption,"隐藏",1689,915);
        if(Chart.canReadDisplay(new DailyPage(hiddenCaption)))throw new AssertionError("conflicting map control");
        JSONObject popupCaption=new JSONObject(lock.toString());
        hit(popupCaption,"充值",794,409);
        if(Chart.canReadDisplay(new DailyPage(popupCaption)))throw new AssertionError("shop overlay on map");
        JSONObject weakCaption=new JSONObject(m.toString());
        weakCaption.getJSONArray("lines").getJSONObject(9).put("score",.71);
        if(!Chart.canReadDisplay(new DailyPage(weakCaption))||Chart.parse(new DailyPage(weakCaption))!=null)
            throw new AssertionError("weak map control still requires a separate read");
        hit(lock,"通关2-4深海扶桑基地",964,520);
        if(Chart.canReadDisplay(new DailyPage(lock)))throw new AssertionError("do not recover a locked map");
        Chart closed=Chart.parse(new DailyPage(lock));
        if(closed==null||closed.open())throw new AssertionError("route locked");
        hit(m,"已通关",1616,270);
        c=Chart.parse(new DailyPage(m));
        if(c==null||!c.cleared)throw new AssertionError("cleared flag");
        hit(m,"确认",1000,686);
        if(Chart.parse(new DailyPage(m))!=null)throw new AssertionError("unexpected dialog");
        JSONObject plan=new JSONObject("{code:'2-5',fleet:2,roster:[]}"),team=new JSONObject("{team:2,ships:[]}");
        java.util.List<String> slots=new java.util.ArrayList<>();
        for(int j=0;j<6;j++){
            slots.add("航母");slots.add("84");
            JSONObject r=new JSONObject("{level:84,type:'航母',gear:['烈风','海毒牙','F4U-7','F4U-7']}").put("name","测试"+j);
            plan.getJSONArray("roster").put(r);
            JSONObject actual=new JSONObject(r.toString()).put("position",j).put("hp","52/52");
            JSONArray g=new JSONArray("[{on:true},{on:true},{on:true},{on:true}]");
            team.getJSONArray("ships").put(actual.put("outfit",new JSONArray().put(g).put(g)));
        }
        Passage route=new Passage(plan);
        JSONObject extended=new JSONObject(plan.toString()).put("extraAir",true);
        if(route.extraAir||!new Passage(extended,true).extraAir)throw new AssertionError("one launch only");
        try{new Passage(extended);throw new AssertionError("aircraft opt-in on ordinary inspection");}
        catch(IllegalArgumentException expected){}
        for(Object value:new Object[]{false,"true",1,2,JSONObject.NULL}){
            try{new Passage(extended.put("extraAir",value),true);throw new AssertionError("invalid air opt-in");}
            catch(IllegalArgumentException expected){}
        }
        JSONObject overCap=new JSONObject(detail.toString());
        JSONArray fields=overCap.getJSONArray("lines");
        fields.remove(fields.length()-1);
        fields.getJSONObject(fields.length()-1).put("text","360|54000");
        for(int j=0;j<6;j++)hit(overCap,"71/76",116+223*j,481);
        try{Provision.cost(new DailyPage(overCap),route);throw new AssertionError("normal cap not enforced");}
        catch(Provision.AirLimit expected){
            if(expected.quote!=360||!expected.getMessage().contains("需360铝")||!expected.getMessage().contains("未提交"))
                throw new AssertionError("explain the checked price without a purchase");
        }
        Passage optedAir=new Passage(new JSONObject(plan.toString()).put("extraAir",true),true);
        if(!Arrays.equals(Provision.cost(new DailyPage(overCap),optedAir),new int[]{96,120,360}))
            throw new AssertionError("checked price opt-in");
        fields.getJSONObject(fields.length()-1).put("text","78/76");
        if(Provision.cost(new DailyPage(overCap),optedAir)!=null)throw new AssertionError("invalid aircraft count");
        if(!Passage.dailyReady(team,2)||Passage.dailyReady(team,1))throw new AssertionError("daily fleet must match");
        for(String key:new String[]{"name","hp","position","level","type"}){
            JSONObject broken=new JSONObject(team.toString());
            broken.getJSONArray("ships").getJSONObject(2).put(key,key.equals("hp")?"10/52":key.equals("name")?"测试0":"");
            if(Passage.dailyReady(broken,2))throw new AssertionError("incomplete supply evidence: "+key);
        }
        JSONObject shortSupply=new JSONObject(team.toString());
        shortSupply.getJSONArray("ships").remove(5);
        if(Passage.dailyReady(shortSupply,2))throw new AssertionError("supply needs six ships");
        JSONObject battleResult=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(battleResult,"战斗结果",844,67);hit(battleResult,"第二舰队",314,83);
        hit(battleResult,"点击继续..",1644,954);hit(battleResult,"MVP",138,524);
        Bitmap life=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        life.eraseColor(Color.rgb(15,17,20));
        Canvas field=new Canvas(life);
        Paint layer=new Paint();
        int green=Color.rgb(51,172,76);
        for(int j=0;j<6;j++){
            hit(battleResult,"测试"+j,156,164+150*j);hit(battleResult,"Lv.84",540,168+150*j);
            hit(battleResult,"航母",574,236+150*j);
            layer.setColor(green);field.drawRect(117,279+150*j,660,290+150*j,layer);
        }
        DailyPage confirmedReport=new DailyPage(battleResult);
        if(BattleReport.read(confirmedReport,life,route)!=63)throw new AssertionError("six health bands");
        for(int j=0;j<6;j++){
            for(int damage:new int[]{Color.BLACK,Color.RED,Color.YELLOW,Color.BLUE}){
                layer.setColor(damage);field.drawRect(388,279+150*j,660,290+150*j,layer);
                if(BattleReport.read(confirmedReport,life,route)!=(63^(1<<j)))throw new AssertionError("damaged or unreadable slot");
            }
            layer.setColor(green);field.drawRect(117,279+150*j,660,290+150*j,layer);
        }
        JSONObject cleanVictory=new JSONObject(battleResult.toString());
        cleanVictory.getJSONArray("lines").remove(3);
        hit(cleanVictory,"胜利！",1168,605);
        if(BattleReport.read(new DailyPage(cleanVictory),life,route)!=63)throw new AssertionError("verified victory, no MVP badge");
        JSONObject small=new JSONObject(cleanVictory.toString());
        JSONObject rank=small.getJSONArray("lines").getJSONObject(small.getJSONArray("lines").length()-1);
        rank.put("text","小胜！").put("box",new JSONArray(new int[]{1166,601,274,115}));
        hit(small,"A",1140,287);
        if(!BattleReport.summary(new DailyPage(small),route)||BattleReport.read(new DailyPage(small),life,route)!=63)
            throw new AssertionError("grade A, no recognized MVP");
        rank.put("text","小胜？");
        if(BattleReport.summary(new DailyPage(small),route))throw new AssertionError("ambiguous victory");
        rank.put("text","小胜").put("score",.85);
        if(!BattleReport.summary(new DailyPage(small),route)||BattleReport.read(new DailyPage(small),life,route)!=0)
            throw new AssertionError("weak grade A can only close");
        rank.put("score",.99);
        hit(small,"中破",146,381);
        if(BattleReport.read(new DailyPage(small),life,route)!=0)throw new AssertionError("grade A cannot override damage");
        JSONObject tactical=new JSONObject(cleanVictory.toString());
        tactical.getJSONArray("lines").getJSONObject(tactical.getJSONArray("lines").length()-1)
          .put("text","战术性胜利！").put("box",new JSONArray(new int[]{1006,607,271,58}));
        hit(tactical,"B",1172,283);
        if(!BattleReport.summary(new DailyPage(tactical),route)||BattleReport.read(new DailyPage(tactical),life,route)!=63)
            throw new AssertionError("tactical B result");
        tactical.getJSONArray("lines").getJSONObject(tactical.getJSONArray("lines").length()-2).put("text","战术性败北");
        if(!BattleReport.summary(new DailyPage(tactical),route)||BattleReport.read(new DailyPage(tactical),life,route)!=0)
            throw new AssertionError("tactical loss can only close");
        JSONObject defeated=new JSONObject(cleanVictory.toString());
        defeated.getJSONArray("lines").getJSONObject(defeated.getJSONArray("lines").length()-1).put("text","败北");
        if(BattleReport.read(new DailyPage(defeated),life,route)!=0)throw new AssertionError("no defeat advance");
        hit(defeated,"MVP",138,524);
        if(BattleReport.read(new DailyPage(defeated),life,route)!=0)throw new AssertionError("MVP does not override loss");
        layer.setColor(Color.RED);field.drawRect(312,279+300,660,290+300,layer);
        if(BattleReport.read(new DailyPage(cleanVictory),life,route)!=59)throw new AssertionError("victory cannot replace HP");
        layer.setColor(green);field.drawRect(117,279+300,660,290+300,layer);
        JSONObject hurt=new JSONObject(battleResult.toString());
        hit(hurt,"中破",146,381);hit(hurt,"胜利！",1168,605);
        hurt.getJSONArray("lines").remove(3);
        if(BattleReport.read(new DailyPage(hurt),life,route)!=0||!BattleReport.summary(new DailyPage(hurt),route))
            throw new AssertionError("never authorize advancement from damage");
        hit(hurt,"使用道具",779,598);
        if(BattleReport.summary(new DailyPage(hurt),route))throw new AssertionError("unexpected prompt on result");
        JSONObject falseName=new JSONObject(battleResult.toString());
        falseName.getJSONArray("lines").getJSONObject(10).put("text","其他船");
        if(BattleReport.read(new DailyPage(falseName),life,route)!=59)throw new AssertionError("wrong third member");
        falseName.getJSONArray("lines").remove(10);
        if(BattleReport.read(new DailyPage(falseName),life,route)!=59)throw new AssertionError("missing third member");
        life.eraseColor(green);
        if(BattleReport.read(confirmedReport,life,route)!=0)throw new AssertionError("solid background");
        life.recycle();
        question.getJSONArray("lines").remove(8);
        DailyPage onward=new DailyPage(question);
        if(!BattleReport.permit(onward,"2-5",1,63,63)||BattleReport.permit(onward,"2-5",2,63,63)||
            BattleReport.permit(onward,"2-5",1,63,31)||BattleReport.permit(onward,"2-5",1,31,63)||
            BattleReport.permit(onward,"2-6",1,63,63))throw new AssertionError("advance guard");
        JSONObject shorter=new JSONObject(question.toString());
        shorter.getJSONArray("lines").getJSONObject(7).put("text","70.0%");
        DailyPage skipped=new DailyPage(shorter);
        if(!BattleReport.permit(skipped,"2-5",1,1,63,63)||BattleReport.permit(skipped,"2-5",1,0,63,63)||
            BattleReport.permit(skipped,"2-5",1,1,0,63)||BattleReport.permit(onward,"2-5",1,1,63,63))
            throw new AssertionError("detour changes fuel only and cannot grant permission");
        JSONObject rounded=new JSONObject(question.toString());
        JSONArray rows26=rounded.getJSONArray("lines");
        rows26.getJSONObject(0).put("text","2-6|深海前哨北方地区");
        JSONObject escort26=new JSONObject(plan.toString()).put("code","2-6");
        escort26.getJSONArray("roster").put(3,new JSONObject("{name:'雷',type:'驱逐',level:90,gear:['九三式水中听音机','三式爆雷投射机']}"));
        Passage smallTank=new Passage(escort26);
        for(int n=1;n<=4;n++){
            rows26.getJSONObject(6).put("text",(100-20*n)+".0%");
            rows26.getJSONObject(7).put("text",(86-20*n)+".7%");
            DailyPage partialFuel=new DailyPage(rounded);
            if(!BattleReport.permit(partialFuel,smallTank,n,1,63,63,null)||
                BattleReport.permit(partialFuel,"2-6",n,1,63,63)||
                BattleReport.permit(partialFuel,smallTank,n,0,63,63,null)||
                BattleReport.permit(partialFuel,smallTank,n,1,63,61,null))
                throw new AssertionError("whole unit fuel cost on a 15 unit destroyer");
        }
        rows26.getJSONObject(6).put("text","40.0%");
        for(String wrong:new String[]{"26.6%","26.8%","26.7","30.0%","2.67%","6.7%","0%"}){
            rows26.getJSONObject(7).put("text",wrong);
            if(BattleReport.permit(new DailyPage(rounded),smallTank,3,1,63,63,null))
                throw new AssertionError("wrong fuel amount");
        }
        rows26.remove(7);
        if(!BattleReport.permit(new DailyPage(rounded),smallTank,3,1,63,63,(fuel,pad)->"26.7%")||
            BattleReport.permit(new DailyPage(rounded),smallTank,3,1,63,63,(fuel,pad)->pad==0?"26.7%":"30%"))
            throw new AssertionError("both local fuel reads must agree");
        JSONObject postTurn=new JSONObject(question.toString());
        postTurn.getJSONArray("lines").getJSONObject(6).put("text","40.0%");
        postTurn.getJSONArray("lines").remove(7);
        int[] strips={0};
        BattleReport.GaugeReader both=(fuel,pad)->{strips[0]++;return fuel?"30.0%":"40.0%";};
        if(BattleReport.permit(new DailyPage(postTurn),"2-5",3,1,63,63)||
           !BattleReport.permit(new DailyPage(postTurn),"2-5",3,1,63,63,both)||strips[0]!=2)
            throw new AssertionError("two confirmations of missing fuel, after failed detour");
        for(String wrong:new String[]{"3O.0%","20.0%","30",null,"300%","40.0%"}){
            if(BattleReport.permit(new DailyPage(postTurn),"2-5",3,1,63,63,
                   (fuel,pad)->pad==0?"30.0%":wrong))throw new AssertionError("uncertain fuel strip");
        }
        hit(postTurn,"30.0%",1168,583);
        postTurn.getJSONArray("lines").getJSONObject(7).put("score",.72);
        if(!BattleReport.permit(new DailyPage(postTurn),"2-5",3,1,63,63,both)||
            BattleReport.permit(new DailyPage(postTurn),"2-5",3,1,63,62,both))
            throw new AssertionError("local gauge cannot override damage");
        for(String wrong:new String[]{"20.0%","30.1%","0%","3.0","30% 20%"}){
            postTurn.getJSONArray("lines").getJSONObject(7).put("text",wrong);
            if(BattleReport.permit(new DailyPage(postTurn),"2-5",3,1,63,63,both))
                throw new AssertionError("never override a conflicting fuel reading");
        }
        postTurn.getJSONArray("lines").getJSONObject(7).put("text","30%");
        hit(postTurn,"30%",1176,588);
        if(BattleReport.permit(new DailyPage(postTurn),"2-5",3,1,63,63,both))
            throw new AssertionError("ambiguous fuel positions");
        shorter.getJSONArray("lines").getJSONObject(6).put("text","20.0%");
        shorter.getJSONArray("lines").getJSONObject(7).put("text","0.0%");
        if(BattleReport.permit(new DailyPage(shorter),"2-5",4,2,63,63))throw new AssertionError("dry ship");
        hit(question,"大破",112,332);
        if(BattleReport.permit(new DailyPage(question),"2-5",1,63,63))throw new AssertionError("no damage advance");
        if(!route.matches(slots)||!route.checkTeam(team).isEmpty())throw new AssertionError("verified ready");
        JSONObject rearrange=new JSONObject(plan.toString()).put("code","2-6").put("fleet",3);
        String[] classes={"战巡","航母","战列","航母","驱逐","战列"};
        JSONArray original=new JSONArray();
        for(int j=0;j<6;j++){
            JSONObject r=rearrange.getJSONArray("roster").getJSONObject(j);
            r.put("type",classes[j]);
            original.put(new JSONObject(r.toString()).put("name",j==1?"旧舰":r.getString("name")));
            original.getJSONObject(j).remove("gear");
        }
        rearrange.put("before",original);
        for(String kind:new String[]{"重巡","轻母","装母"}){
            JSONObject shortWay=new JSONObject(rearrange.toString());
            JSONArray northParty=shortWay.getJSONArray("roster"),prior=shortWay.getJSONArray("before");
            for(int i=0;i<6;i++){
                JSONObject old=prior.getJSONObject(i),ship=northParty.getJSONObject(i);
                old.put("name",ship.getString("name")).put("level",96);
                ship.put("level",96);
            }
            northParty.getJSONObject(0).put("name","新旗舰").put("type",kind)
                .put("gear",new JSONArray(kind.equals("重巡")?"['英国双联8英寸炮','英国双联8英寸炮','91式穿甲弹','91式穿甲弹']":"['烈风','烈风','天河','天河']"));
            Regroup shortcut=new Regroup(shortWay);
            if(!shortcut.target.northShortcut())throw new AssertionError("shortcut not recognised");
            try{new Regroup(shortWay.put("code","7-4"));throw new AssertionError("no shortcut in another chapter");}
            catch(IllegalArgumentException ok){}
            shortWay.put("code","2-6");
            prior.getJSONObject(5).put("name","另一艘战列");
            try{new Regroup(shortWay);throw new AssertionError("do not combine two reliefs for C");}
            catch(IllegalArgumentException ok){}
            prior.getJSONObject(5).put("name",northParty.getJSONObject(5).getString("name"));
            northParty.getJSONObject(0).put("level",89);
            try{new Regroup(shortWay);throw new AssertionError("low level north flagship");}
            catch(IllegalArgumentException ok){}
        }
        JSONObject replaced=new JSONObject(original.getJSONObject(1).toString()).put("position",1).put("hp","44/59");
        JSONObject observed=new JSONObject(replaced.toString()).put("photo","ignored");
        JSONObject rest=Regroup.resting(replaced,observed);
        if(rest==null||rest.length()!=5||rest.has("photo")||rest.getInt("position")!=1)
            throw new AssertionError("only confirmed outgoing health");
        if(Regroup.resting(replaced,observed.put("hp","46/59"))!=null||
           Regroup.resting(replaced,observed.put("hp","44/59").put("position",2))!=null||
           Regroup.resting(replaced,observed.put("position",1).put("name","其他舰"))!=null||
           Regroup.resting(replaced.put("hp","59/59"),replaced)!=null)
            throw new AssertionError("do not defer a healthy, ambiguous or changed outgoing member");
        JSONObject leadPlan=new JSONObject(rearrange.toString()).put("code","2-5");
        leadPlan.getJSONArray("before").getJSONObject(1).put("name","测试1");
        leadPlan.getJSONArray("before").getJSONObject(0).put("name","轮休重巡").put("type","重巡");
        JSONObject newLead=leadPlan.getJSONArray("roster").getJSONObject(0);
        newLead.put("gear",new JSONArray("['法国四联380毫米炮','法国四联380毫米炮','法国四联380毫米炮','91式穿甲弹']"));
        try{new Regroup(leadPlan);throw new AssertionError("inexperienced lead");}catch(IllegalArgumentException ok){}
        newLead.put("level",85);new Regroup(leadPlan);
        leadPlan.getJSONArray("before").getJSONObject(0).put("type","驱逐");
        try{new Regroup(leadPlan);throw new AssertionError("unexpected original lead");}catch(IllegalArgumentException ok){}
        JSONObject mixedPlan=new JSONObject(rearrange.toString()).put("code","2-5");
        JSONArray mixedStart=mixedPlan.getJSONArray("before");
        mixedStart.getJSONObject(1).put("name","测试1");
        mixedStart.getJSONObject(2).put("name","备用航母").put("type","航母");
        JSONObject battleship=mixedPlan.getJSONArray("roster").getJSONObject(2);
        try{new Regroup(mixedPlan);throw new AssertionError("missing shell");}catch(IllegalArgumentException ok){}
        battleship.put("gear",new JSONArray("['德国双联406毫米炮','德国双联406毫米炮','91式穿甲弹']"));
        new Regroup(mixedPlan);
        battleship.put("level",74);
        try{new Regroup(mixedPlan);throw new AssertionError("low level");}catch(IllegalArgumentException ok){}
        battleship.put("level",84);
        mixedStart.getJSONObject(3).put("type","重巡");
        mixedPlan.getJSONArray("roster").getJSONObject(3).put("type","重巡");
        try{new Regroup(mixedPlan);throw new AssertionError("keep two carriers");}catch(IllegalArgumentException ok){}
        JSONObject choices=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(choices,"选择舰船点击右侧星标可切换显示全部舰船和标记的舰船",132,35);
        hit(choices,"船坞容量",1534,35);hit(choices,"排列顺序",1678,526);
        hit(choices,"快速编队",1670,311);hit(choices,"显示切换",1676,140);
        hit(choices,"全部舰船",1636,198);hit(choices,"详情关",1674,426);
        hit(choices,"类型",1712,669);hit(choices,"全部",1712,720);
        if(Regroup.grid(new DailyPage(choices)))throw new AssertionError("unverified order");
        hit(choices,"等级↓",1692,575);
        if(!Regroup.grid(new DailyPage(choices))||!"全部".equals(Regroup.typeFilter(new DailyPage(choices))))
            throw new AssertionError("descending level grid");
        JSONObject order=choices.getJSONArray("lines").getJSONObject(9);
        order.put("score",.76);
        if(!Regroup.grid(new DailyPage(choices)))throw new AssertionError("known level arrow next to four anchors");
        order.put("score",.58);
        if(Regroup.grid(new DailyPage(choices))||!Regroup.exitGrid(new DailyPage(choices))||
           !Regroup.grid(new DailyPage(choices),"等级")||Regroup.grid(new DailyPage(choices),"排列"))
            throw new AssertionError("return is independent from sort, selection requires a crop");
        order.put("text","等级↑");
        if(Regroup.grid(new DailyPage(choices)))throw new AssertionError("other sort direction");
        order.put("text","等级↓").put("score",.98);
        JSONObject conflict=new JSONObject(choices.toString());
        hit(conflict,"装甲",1670,574);
        if(Regroup.grid(new DailyPage(conflict)))throw new AssertionError("other sort label");
        hit(choices,"解除",584,685);
        if(Regroup.grid(new DailyPage(choices))||Regroup.exitGrid(new DailyPage(choices))||
           Regroup.grid(new DailyPage(choices),"等级"))throw new AssertionError("ship dialog over grid");
        JSONObject filterSheet=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(filterSheet,"8类型",1706,23);hit(filterSheet,"全部",1024,90);
        hit(filterSheet,"航母",1035,193);hit(filterSheet,"轻母",1216,191);hit(filterSheet,"装母",1385,190);
        hit(filterSheet,"重巡",1210,293);hit(filterSheet,"驱逐",1214,391);
        hit(filterSheet,"潜艇",1558,387);hit(filterSheet,"战巡",1026,289);hit(filterSheet,"战列",1558,188);
        hit(filterSheet,"全部",1024,688);hit(filterSheet,"大型",1024,784);hit(filterSheet,"中型",1202,784);
        hit(filterSheet,"小型",1380,784);hit(filterSheet,"主力",1556,780);hit(filterSheet,"护卫",1736,784);
        hit(filterSheet,"类型",1714,673);hit(filterSheet,"全部",1714,724);
        hit(filterSheet,"取消",1318,895);hit(filterSheet,"确定",1688,895);
        DailyPage menu=new DailyPage(filterSheet);
        Bitmap selection=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Paint brush=new Paint();brush.setColor(Color.rgb(0,130,224));
            Canvas paint=new Canvas(selection);
            if(FleetFilter.chosen(menu,selection,"战巡"))throw new AssertionError("no selected filter");
            paint.drawRect(992,85,1133,141,brush);
            if(FleetFilter.chosen(menu,selection,"全部")||FleetFilter.button(menu,"全部")[1]!=115||
               FleetFilter.button(menu,"重巡")[0]!=1243||FleetFilter.button(menu,"重巡")[1]!=311)
                throw new AssertionError("class filter must not reset the size or use the background");
            paint.drawRect(992,680,1133,740,brush);
            if(!FleetFilter.chosen(menu,selection,"全部")||FleetFilter.chosen(menu,selection,"战巡")||
               FleetFilter.button(menu,"确定")!=null||FleetFilter.cancel(menu)==null)throw new AssertionError("wrong filter target");
            paint.drawRect(992,280,1133,339,brush);
            if(FleetFilter.chosen(menu,selection,"战巡"))throw new AssertionError("multi-select");
            paint.drawColor(Color.BLACK);paint.drawRect(992,280,1133,339,brush);
            if(!FleetFilter.chosen(menu,selection,"战巡"))throw new AssertionError("specific class clears size");
            paint.drawRect(992,680,1133,740,brush);
            if(FleetFilter.chosen(menu,selection,"战巡"))throw new AssertionError("inconsistent size selection");
            paint.drawColor(Color.BLACK);paint.drawRect(1180,288,1308,336,brush);
            if(!FleetFilter.chosen(menu,selection,"重巡"))throw new AssertionError("heavy cruiser filter match");
            paint.drawColor(Color.BLACK);paint.drawRect(1354,184,1489,237,brush);
            if(!FleetFilter.chosen(menu,selection,"装母")||FleetFilter.chosen(menu,selection,"航母")||
               FleetFilter.chosen(menu,selection,"轻母"))throw new AssertionError("armoured carrier filter is separate");
            paint.drawColor(Color.BLACK);paint.drawRect(992,280,1133,339,brush);
            JSONObject iconSheet=new JSONObject(filterSheet.toString());
            org.json.JSONArray iconLines=iconSheet.getJSONArray("lines");
            iconLines.getJSONObject(iconLines.length()-1).put("text","√确定").put("box",new JSONArray("[1601,893,176,48]"));
            iconLines.getJSONObject(iconLines.length()-2).put("text","X取消").put("box",new JSONArray("[1231,893,181,48]"));
            DailyPage icons=new DailyPage(iconSheet);
            if(FleetFilter.cancel(icons)==null||!FleetFilter.chosen(icons,selection,"战巡"))throw new AssertionError("embedded icons");
            hit(iconSheet,"确定",850,590);
            if(FleetFilter.cancel(new DailyPage(iconSheet))!=null)throw new AssertionError("multiple dialogs");
            hit(filterSheet,"购买",1441,611);
            if(FleetFilter.chosen(new DailyPage(filterSheet),selection,"战巡")||FleetFilter.cancel(new DailyPage(filterSheet))!=null)
                throw new AssertionError("dangerous dialog");
        }finally{selection.recycle();}
        Regroup change=new Regroup(rearrange);
        JSONObject standby=new JSONObject("{lock:'main',name:{text:'测试1',score:.98},level:{text:'LV.84',score:.97},type:{text:'航母(E国)',score:.95}}");
        JSONObject expectedRelief=change.target.roster.getJSONObject(1);
        if(!Regroup.reference(standby,expectedRelief))throw new AssertionError("known replacement");
        JSONObject armoured=new JSONObject("{name:'大凤',type:'装母',level:110}");
        JSONObject trad=new JSONObject("{lock:'main',name:{text:'大鳳',score:.99},level:{text:'LV.110',score:.99},type:{text:'装母(J国)',score:.95}}");
        if(!Regroup.reference(trad,armoured)||!Passage.normalize("大鳳").equals(Passage.normalize("大凤")))
            throw new AssertionError("traditional display name for the same carrier");
        JSONObject tradPage=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(tradPage,"装母(J国)",508,444);hit(tradPage,"LV.110★★★★★★",510,474);hit(tradPage,"大鳳",574,524);
        trad.getJSONObject("type").put("score",.82);
        if(!Regroup.confirmCard(new DailyPage(tradPage),trad,armoured,2))
            throw new AssertionError("carrier card and its own row must agree");
        for(String different:new String[]{"龙鳳","大鳯","鳳","大鳳改","大凤二号"}){
            trad.getJSONObject("name").put("text",different);
            if(Regroup.confirmCard(new DailyPage(tradPage),trad,armoured,2))
                throw new AssertionError("not an exact alias");
        }
        trad.getJSONObject("name").put("text","大鳳");
        if(Regroup.confirmCard(new DailyPage(tradPage),trad.put("lock","copy"),armoured,2)||
           Regroup.confirmCard(new DailyPage(tradPage),trad.put("lock","main").put("activity","远征中"),armoured,2))
            throw new AssertionError("an alias cannot override occupation or lock");
        for(String lockState:new String[]{"copy","unknown",""}){
            if(Regroup.reference(standby.put("lock",lockState),expectedRelief))throw new AssertionError("not main");
        }
        standby.put("lock","main").put("activity","远征中");
        if(Regroup.reference(standby,expectedRelief))throw new AssertionError("occupied replacement");
        standby.remove("activity");
        standby.getJSONObject("level").put("text","LV.83");
        if(Regroup.reference(standby,expectedRelief))throw new AssertionError("wrong level");
        standby.getJSONObject("level").put("text","LV.84");
        standby.getJSONObject("type").put("score",.73);
        if(Regroup.reference(standby,expectedRelief))throw new AssertionError("uncertain hull");
        JSONObject rowLabels=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(rowLabels,"航母(E国)",508,442);hit(rowLabels,"LV.84★★★★★★",508,476);hit(rowLabels,"测试1",576,526);
        JSONObject heldPage=new JSONObject(rowLabels.toString());
        JSONArray heldCards=new JSONArray();
        for(int i=0;i<7;i++)heldCards.put(new JSONObject());
        heldPage.put("cards",heldCards);
        JSONObject unavailable=new JSONObject(standby.toString());
        heldCards.put(2,unavailable);
        for(String status:new String[]{"远征中","修理中","入浴中","出征中","忙碌"}){
            unavailable.put("activity",status);
            String reason=Regroup.occupied(new DailyPage(heldPage),expectedRelief);
            if(("忙碌".equals(status)?reason!=null:!status.equals(reason))||
               Regroup.confirmCard(new DailyPage(heldPage),unavailable,expectedRelief,2))
                throw new AssertionError("occupied status must only exclude, never permit");
        }
        unavailable.put("activity","修理中").put("lock","copy");
        if(Regroup.occupied(new DailyPage(heldPage),expectedRelief)!=null)throw new AssertionError("busy copy");
        unavailable.put("lock","main").getJSONObject("level").put("text","LV.83");
        if(Regroup.occupied(new DailyPage(heldPage),expectedRelief)!=null)throw new AssertionError("busy wrong level");
        unavailable.getJSONObject("level").put("text","LV.84");
        heldCards.put(2,new JSONObject()).put(1,unavailable);
        if(Regroup.occupied(new DailyPage(heldPage),expectedRelief)!=null)throw new AssertionError("busy adjacent card");
        JSONObject croppedLabels=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(croppedLabels,"测试1",576,526);
        JSONObject croppedCard=new JSONObject(standby.toString());
        croppedCard.remove("level");
        if(Regroup.confirmCard(new DailyPage(croppedLabels),croppedCard,expectedRelief,2,"航母","LV.84"))throw new AssertionError("no type filter");
        hit(croppedLabels,"航母",1710,722);
        if(!Regroup.confirmCard(new DailyPage(croppedLabels),croppedCard,expectedRelief,2,"航母","LV.84")||
            Regroup.confirmCard(new DailyPage(croppedLabels),croppedCard,expectedRelief,2,"战巡","LV.84")||
            Regroup.confirmCard(new DailyPage(croppedLabels),croppedCard,expectedRelief,2,"航母","LV.83"))
            throw new AssertionError("isolated class and level");
        hit(croppedLabels,"战巡",508,442);
        if(Regroup.confirmCard(new DailyPage(croppedLabels),croppedCard,expectedRelief,2,"航母","LV.84"))throw new AssertionError("high confidence veto");
        if(!Regroup.confirmCard(new DailyPage(rowLabels),standby,expectedRelief,2))throw new AssertionError("separate row read");
        for(String decorated:new String[]{"LV.84★*☆","Lv.84✪✰","LV.83★★","LV.841☆","LV.84修理中","LV.84★★5"}){
            JSONObject marks=new JSONObject(rowLabels.toString());
            marks.getJSONArray("lines").getJSONObject(1).put("text",decorated);
            boolean ok=decorated.equals("LV.84★*☆")||decorated.equals("Lv.84✪✰");
            if(Regroup.confirmCard(new DailyPage(marks),standby,expectedRelief,2)!=ok)
                throw new AssertionError("decorated rank conflict");
        }
        Regroup.Ribbon rolling=new Regroup.Ribbon("北方联合·测试舰");
        if(rolling.add(3,1,"北方联合测")||rolling.add(3,1,"合测试舰")||
           rolling.add(3,1,"北方联合测")||!rolling.add(3,1,"合测试舰"))
            throw new AssertionError("two complete readings of the same moving name");
        if(rolling.add(3,2,"合测试舰")||rolling.add(4,2,"北方联合测")||rolling.add(3,2,"北方联合测"))
            throw new AssertionError("another portrait or slot resets evidence");
        for(int repeat=0;repeat<3;repeat++){
            if(rolling.add(2,3,"北方联合")||rolling.add(2,3,"合测试舰"))
                throw new AssertionError("one shared letter cannot complete a name");
        }
        if(rolling.add(2,3,"北方另一舰")||rolling.add(2,3,"合测试舰")||
           rolling.add(2,3,"北方联合测")||rolling.add(2,3,"北方联合测"))
            throw new AssertionError("changed label clears the proof");
        if(!Regroup.rankNoise("LV.1i0",110)||Regroup.rankNoise("LV.110",111)||
           Regroup.rankNoise("LV.1i1",110)||Regroup.rankNoise("LV.ii0",110)||Regroup.rankNoise("LV.1i0修",110))
            throw new AssertionError("ambiguous glyph is not a competing number");
        JSONObject prefixed=new JSONObject(standby.toString());
        prefixed.getJSONObject("level").put("text","·LV.84");
        if(Regroup.confirmCard(new DailyPage(rowLabels),prefixed,expectedRelief,2,"航母","LV.84"))
            throw new AssertionError("no matching filter for prefixed level");
        JSONObject filtered=new JSONObject(rowLabels.toString());
        hit(filtered,"航母",1710,722);
        DailyPage sameFilter=new DailyPage(filtered);
        for(String tag:new String[]{"·LV.84","+LV.84","1LV.84","·LV.83","·LV.841","·LV.84修","舰LV.84","?84"}){
            prefixed.getJSONObject("level").put("text",tag);
            boolean expected=tag.equals("·LV.84")||tag.equals("+LV.84");
            if(Regroup.confirmCard(sameFilter,prefixed,expectedRelief,2,"航母","LV.84")!=expected||
                Regroup.confirmCard(sameFilter,prefixed,expectedRelief,2,"航母","LV.83")||
                Regroup.confirmCard(sameFilter,prefixed,expectedRelief,2,"轻母","LV.84")||
                Regroup.confirmCard(sameFilter,prefixed,expectedRelief,2)||
                Regroup.confirmCard(new DailyPage(rowLabels),prefixed,expectedRelief,2,"航母","LV.84"))
                throw new AssertionError("prefixed rank requires corroboration");
        }
        if(Regroup.confirmCard(new DailyPage(rowLabels),standby,expectedRelief,1))throw new AssertionError("adjacent row");
        standby.getJSONObject("level").put("text","LV.83");
        if(Regroup.confirmCard(new DailyPage(rowLabels),standby,expectedRelief,2))throw new AssertionError("conflicting level");
        standby.getJSONObject("level").put("text","LV.84");
        hit(rowLabels,"LV.82",511,476);
        if(Regroup.confirmCard(new DailyPage(rowLabels),standby,expectedRelief,2))throw new AssertionError("doubled level");
        JSONObject seenGroup=new JSONObject().put("team",3).put("ships",new JSONArray(original.toString()));
        for(int i=0;i<6;i++)seenGroup.getJSONArray("ships").getJSONObject(i).put("position",i);
        if(change.next(seenGroup)!=1)throw new AssertionError("single fleet replacement");
        if(change.partial()!=null)throw new AssertionError("no result before roster verification");
        try{change.verifiedRoster(seenGroup);throw new AssertionError("still waiting for replacement");}
        catch(IllegalStateException ok){}
        seenGroup.getJSONArray("ships").getJSONObject(1).put("name","测试1");
        if(change.next(seenGroup)!=-1)throw new AssertionError("idempotent fleet");
        JSONObject justChanged=new JSONObject(seenGroup.toString()).put("kind","team");
        change.verifiedRoster(justChanged);
        justChanged.getJSONArray("ships").getJSONObject(0).put("outfit",new JSONArray("[[],[]]")).put("consistent",true);
        justChanged.put("verifiedLoadout",23);
        JSONObject stopped=change.partial();
        if(!stopped.getBoolean("regroup")||!stopped.getBoolean("rosterOnly")||stopped.has("verifiedLoadout")||
           stopped.getJSONArray("ships").getJSONObject(0).has("outfit")||stopped.getJSONArray("ships").getJSONObject(0).has("consistent")||
           !stopped.getString("review").contains("1/6")||change.next(stopped)!=-1)
            throw new AssertionError("partial regroup cannot certify any equipment");
        try{change.next(seenGroup.put("team",2));throw new AssertionError("changed fleet");}catch(IllegalStateException ok){}
        try{new Regroup(rearrange.put("fleet",1));throw new AssertionError("protected fleet");}catch(IllegalArgumentException ok){}
        new Regroup(rearrange.put("fleet",3).put("code","2-5"));
        try{new Regroup(rearrange.put("code","1-2"));throw new AssertionError("unsupported route");}catch(IllegalArgumentException ok){}
        JSONObject doubleChange=new JSONObject(rearrange.toString()).put("code","2-5");
        doubleChange.getJSONArray("before").getJSONObject(3).put("name","备用");
        try{new Regroup(doubleChange);throw new AssertionError("only one relief");}catch(IllegalArgumentException ok){}
        JSONObject brigade=new JSONObject(rearrange.toString()).put("code","7-5");
        for(int j=0;j<6;j++){
            brigade.getJSONArray("before").getJSONObject(j).put("level",85);
            brigade.getJSONArray("roster").getJSONObject(j).put("level",85);
        }
        new Regroup(brigade);
        brigade.getJSONArray("roster").getJSONObject(1).put("level",74);
        try{new Regroup(brigade);throw new AssertionError("underleveled for seventh world");}catch(IllegalArgumentException ok){}
        rearrange.put("code","7-4").getJSONArray("before").getJSONObject(0).put("name","测试1");
        try{new Regroup(rearrange);throw new AssertionError("cross-slot move");}catch(IllegalArgumentException ok){}
        slots.set(1,"85");
        if(route.matches(slots))throw new AssertionError("level mismatch");
        JSONObject last=team.getJSONArray("ships").getJSONObject(5);
        for(String v:new String[]{"","0/0","23/50","52/5","52/52.","未知"}){
            last.put("hp",v);
            if(route.checkTeam(team).isEmpty())throw new AssertionError("unhealthy");
        }
        last.put("hp","52/52").getJSONArray("outfit").getJSONArray(0).getJSONObject(1).put("on",false);
        if(route.checkTeam(team).isEmpty())throw new AssertionError("empty mount");
        try{new Passage(plan.put("fastBudget",10));throw new AssertionError("injected action");}catch(IllegalArgumentException ok){}
    }
    private void checkNumbers(Vision v)throws Exception{
        checkChart(v);
        verifyOrder(v);
        JSONObject dock=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(dock,"编队",296,23);hit(dock,"补给",548,23);hit(dock,"装备",792,23);hit(dock,"修理舰船",1706,27);
        hit(dock,"战列(S国)",146,641);hit(dock,"LV.102★★★★",146,680);hit(dock,"测试舰",228,742);hit(dock,"100/102",304,712);
        if(!FleetRead.header(dock))throw new AssertionError("lineup header");
        if(!FleetRead.waitForTransition(dock,0,-1,0)||FleetRead.waitForTransition(dock,0,1,0)||
            FleetRead.waitForTransition(dock,-1,-1,0)||FleetRead.waitForTransition(dock,2,-1,2))
            throw new AssertionError("only reread an expected tab briefly");
        for(String word:new String[]{"确认","快速编队","是否","退出","使用道具","购买","网络连接","更换中","选择舰船","重试"}){
            JSONObject unsafe=new JSONObject(dock.toString());hit(unsafe,word,788,648);
            if(FleetRead.waitForTransition(unsafe,2,-1,0))throw new AssertionError("no reread through prompt");
        }
        class Tabs implements Vision.Device{
            int[] tabs;int count;
            Tabs(int... frames){tabs=frames;}
            public boolean live(){return true;}
            public void stage(String name){}
            public boolean move(int x,int y,int u,int v,int t){throw new AssertionError("tab probe must never tap");}
            public Bitmap frame(){
                int tab=tabs[count++];
                Bitmap shot=Bitmap.createBitmap(960,540,Bitmap.Config.ARGB_8888);
                if(tab>=0){
                    Canvas view=new Canvas(shot);
                    Paint label=new Paint();label.setColor(Color.WHITE);
                    view.drawRect(370,8,460,46,label);
                    int center=new int[]{1477,1568,1658,1746}[tab]/2;
                    view.drawRect(center-13,65,center+13,97,label);
                }
                return shot;
            }
        }
        Tabs dim=new Tabs(-1,2);
        Bitmap stableKit=FleetRead.kitFrame(dim,960,540,2);
        if(dim.count!=2||FleetRead.active(stableKit,828)!=2)throw new AssertionError("transition did not settle");
        stableKit.recycle();
        for(Tabs t:new Tabs[]{new Tabs(1),new Tabs(-1,0),new Tabs(-1,-1,-1)}){
            try{FleetRead.kitFrame(t,960,540,2).recycle();throw new AssertionError("wrong or unknown equipment tab");}
            catch(IllegalStateException expected){}
            if(t.count!=t.tabs.length)throw new AssertionError("unbounded tab wait");
        }
        JSONObject ship=FleetRead.member(Daily.lines(dock),0);
        if(ship==null||!ship.getString("name").equals("测试舰")||ship.getInt("level")!=102||
            FleetRead.member(Daily.lines(dock),1)!=null)throw new AssertionError("roster clip");
        JSONObject doubleBand=new JSONObject(dock.toString());
        hit(doubleBand,"102/102",291,714);
        JSONObject repeatedBand=FleetRead.member(Daily.lines(doubleBand),0);
        if(repeatedBand==null||repeatedBand.has("hp"))throw new AssertionError("ambiguous gauge");
        hit(dock,"战巡(E国)",1524,639);hit(dock,"Lv.",1525,681);hit(dock,"106",1577,681);hit(dock,"示例",1624,742);
        JSONObject last=FleetRead.member(Daily.lines(dock),5);
        if(last==null||last.getInt("level")!=106)throw new AssertionError("split level read");
        hit(dock,"71",1584,680);
        if(FleetRead.member(Daily.lines(dock),5)!=null)throw new AssertionError("ambiguous split level");
        hit(dock,"另一艘",236,742);
        if(FleetRead.member(Daily.lines(dock),0)!=null)throw new AssertionError("overlapping names");
        hit(dock,"确定",178,442);
        if(FleetRead.header(dock))throw new AssertionError("not plain lineup");
        JSONObject twice=new JSONObject(ship.toString()).put("hp","100／102");
        if(!FleetRead.repeatedHP(ship,twice)||FleetRead.repeatedHP(ship,new JSONObject(ship.toString()).put("hp","102/102")))
            throw new AssertionError("inconsistent durability");
        for(String hp:new String[]{"","100/002","0/0","10/5","3/3!","8888/8888"}){
            JSONObject wrong=new JSONObject(ship.toString()).put("hp",hp);
            if(FleetRead.repeatedHP(wrong,wrong))throw new AssertionError("invalid durability "+hp);
        }

        JSONObject aTeam=new JSONObject().put("team",1).put("ships",new org.json.JSONArray().put(ship));
        JSONObject refreshed=new JSONObject(aTeam.toString());
        refreshed.getJSONArray("ships").getJSONObject(0).put("hp","102/102");
        FleetRead.supplement(aTeam,refreshed);
        if(!ship.getString("hp").equals("102/102"))throw new AssertionError("prefer latest confirmed reading");
        refreshed.getJSONArray("ships").getJSONObject(0).remove("hp");
        FleetRead.supplement(aTeam,refreshed);
        if(ship.has("hp"))throw new AssertionError("do not retain stale full health");
        JSONObject bTeam=new JSONObject().put("team",1).put("ships",new org.json.JSONArray().put(last));
        ship.put("hp","102/102");
        FleetRead.supplement(aTeam,bTeam);
        if(ship.has("hp"))throw new AssertionError("missing slot cannot keep a full gauge");
        if(aTeam.getJSONArray("ships").length()!=2)throw new AssertionError("return to team");
        try{FleetRead.supplement(aTeam,new JSONObject(bTeam.toString()).put("team",2));throw new AssertionError("changed tab");}
        catch(IllegalStateException expected){}
        JSONObject kit=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(kit,"演示舰",1183,52);hit(kit,"当前装备",1740,215);
        hit(kit,"耐久",1473,761);hit(kit,"装甲",1476,794);hit(kit,"火力",1691,757);hit(kit,"索敌",1691,932);
        hit(kit,"406毫米炮",1175,389);hit(kit,"火力+21",1176,436);hit(kit,"命中+6",1176,476);
        if(!Outfit.matches(kit,"演示舰")||Outfit.matches(kit,"同名测试"))throw new AssertionError("kit identity");
        hit(kit,"卸下",1218,545);
        if(Outfit.matches(kit,"演示舰"))throw new AssertionError("unsafe kit popup");
        Bitmap fields=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        Canvas form=new Canvas(fields);form.drawColor(Color.rgb(24,45,70));
        Paint ink=new Paint(Paint.ANTI_ALIAS_FLAG);ink.setColor(Color.rgb(255,215,40));
        ink.setTextSize(30);ink.setFakeBoldText(true);
        int pos=1326;
        for(String value:new String[]{"52","6","319"}){
            form.drawText(value,pos,153,ink);
            JSONObject out=v.digits(fields,pos-20,107,pos+124,172,true);
            if(out==null||!out.optString("text").equals(value))throw new AssertionError("read short number "+value);
            pos+=210;
        }
        if(v.digits(fields,500,107,640,172,true)!=null)throw new AssertionError("empty stock");
        ink.setColor(Color.WHITE);ink.setTextSize(32);
        form.drawText("战巡",305,480,ink);
        form.drawText("(U)",376,480,ink);
        ink.setColor(Color.YELLOW);form.drawText("LV.90",304,506,ink);
        if(!"战巡".equals(Regroup.shipClass(v,fields,298,0)))throw new AssertionError("class word clipped");
        ink.setColor(Color.WHITE);
        form.drawText("315",1571,539,ink);
        form.drawLine(1646,513,1644,542,ink);
        ink.setColor(Color.CYAN);form.drawText("82142",1668,539,ink);
        if(!Provision.priceProof(v,fields,315)||Provision.priceProof(v,fields,351))
            throw new AssertionError("price separate from balance");
        JSONObject inventory=new JSONObject("{width:1920,height:1080,lines:[]}");
        int xx=300;
        for(String tab:new String[]{"建造","解装","开发","废弃"}){hit(inventory,tab,xx,20);xx+=248;}
        hit(inventory,"开始建造",1508,314);
        hit(inventory,"152",1256,119);
        JSONObject icon=inventory.getJSONArray("lines").getJSONObject(5);
        icon.put("score",.77);
        Inspection yard=new Inspection(getTargetContext());
        JSONObject ambiguous=new JSONObject(inventory.toString());
        ambiguous.getJSONArray("lines").getJSONObject(5).put("score",.98);
        hit(inventory,"319",1742,125);
        Inspection.refineYard(v,inventory,fields);
        if(!Arrays.equals(yard.inventory(inventory),new int[]{52,6,319}))throw new AssertionError("icon read as amount");
        Inspection.refineYard(v,ambiguous,fields);
        if(yard.action("develop",ambiguous)!=null)throw new AssertionError("unexpected fourth number");
        JSONObject iconOverlap=new JSONObject(inventory.toString());
        hit(iconOverlap,"152",1260,116);
        JSONObject different=new JSONObject(iconOverlap.toString());
        different.getJSONArray("lines").getJSONObject(different.getJSONArray("lines").length()-1).put("text","157");
        ink.setColor(Color.rgb(50,176,233));form.drawRect(1278,124,1306,155,ink);
        Inspection.refineYard(v,iconOverlap,fields);
        if(!Arrays.equals(yard.inventory(iconOverlap),new int[]{52,6,319}))throw new AssertionError("confirmed icon and exact suffix");
        Inspection.refineYard(v,different,fields);
        if(yard.action("develop",different)!=null)throw new AssertionError("conflicting inventory suffix");
        JSONObject broad=new JSONObject(inventory.toString());
        hit(broad,"52",1258,123);
        JSONArray broadRows=broad.getJSONArray("lines");
        broadRows.getJSONObject(broadRows.length()-1).put("box",new JSONArray(new int[]{1258,123,106,39}));
        JSONObject conflict=new JSONObject(broad.toString());
        conflict.getJSONArray("lines").getJSONObject(broadRows.length()-1).put("text","53");
        Inspection.refineYard(v,broad,fields);
        if(!Arrays.equals(yard.inventory(broad),new int[]{52,6,319}))throw new AssertionError("identical overlapping icon and isolated amount");
        Inspection.refineYard(v,conflict,fields);
        if(yard.action("develop",conflict)!=null)throw new AssertionError("same size and conflicting digits");
        JSONObject overNumber=new JSONObject(inventory.toString());
        hit(overNumber,"52",1320,127);
        Inspection.refineYard(v,overNumber,fields);
        if(yard.action("develop",overNumber)!=null)throw new AssertionError("true duplicate remains ambiguous");
        fields.recycle();
    }
    private void verifyOrder(Vision vision)throws Exception{
        Factory factory=new Factory(getTargetContext());
        JSONObject plain=new JSONObject("{width:1920,height:1080,lines:[]}");
        String[] labels={"燃料","弹药","钢材","铝材","建造日志","建造预览","批量建造","建造","船坞容量","32/80"};
        int[] xs={326,1068,324,1068,1622,1624,1626,1670,1632,1636};
        int[] ys={216,216,651,653,698,585,819,927,222,277};
        for(int n=0;n<labels.length;n++)hit(plain,labels[n],xs[n],ys[n]);
        if(!Factory.page(plain)||Factory.room(plain)!=48)throw new AssertionError("single order");
        if(Factory.wheel("490130600400",Factory.LOW)!=0||Factory.wheel(Factory.LOW,Factory.LOW)!=-1)
            throw new AssertionError("wheel order");
        if(Factory.direction("490130600400",Factory.LOW,0)!=-1||
                Factory.direction("090030060030",Factory.LOW,1)!=1)throw new AssertionError("wheel steps");
        if(Factory.wheel("030030600400",Factory.LOW)!=7||Factory.isolated("030030600400","030030300410",6)||
            !Factory.isolated("030030600400","030030300400",6))throw new AssertionError("wheel inertia");
        if(!Factory.changed("490130600400","390130600400",0)||Factory.changed("490130600400","390140600400",0))
            throw new AssertionError("wrong field moved");
        if(Factory.changed("490130600400","490130600400",0))throw new AssertionError("no movement");
        if(!Factory.affordable(new int[]{31,30,60,30},Factory.LOW)||Factory.affordable(new int[]{30,29,60,30},Factory.LOW))
            throw new AssertionError("cost mismatch");
        JSONObject full=new JSONObject(plain.toString());
        full.getJSONArray("lines").getJSONObject(9).put("text","80/80");
        if(Factory.room(full)!=0)throw new AssertionError("full dock");
        for(String bad:new String[]{"使用快速建造","钻石","批量建造","取消","是否","购买","网络异常","确定","建造"}){
            JSONObject changed=new JSONObject(plain.toString());
            hit(changed,bad,1674,929);
            if(Factory.page(changed))throw new AssertionError("ambiguous build "+bad);
        }
        Bitmap canvas=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        Canvas dest=new Canvas(canvas);dest.drawColor(Color.rgb(237,237,237));
        Paint brush=new Paint(Paint.FILTER_BITMAP_FLAG);
        brush.setColor(Color.rgb(234,208,51));dest.drawRect(1590,811,1860,890,brush);
        brush.setColor(Color.rgb(36,124,216));dest.drawRect(1590,912,1860,1006,brush);
        if(!Factory.buttons(canvas))throw new AssertionError("single and batch");
        for(String pattern:new String[]{"490130600400","030030060030"}){
            brush.setColor(Color.rgb(237,237,237));dest.drawRect(300,365,1510,967,brush);
            for(int i=0;i<12;i++){
                Bitmap glyph=Factory.template(getTargetContext(),pattern.charAt(i)-'0');
                int x=Factory.x(i),y=Factory.y(i),dw=Math.round(glyph.getWidth()*.75f),dh=Math.round(glyph.getHeight()*.75f);
                dest.drawBitmap(glyph,null,new Rect(x-dw,y-dh,x+dw,y+dh),brush);
                glyph.recycle();
            }
            String code=factory.read(vision,canvas,true);
            if(!pattern.equals(code)||Factory.low(code)!=pattern.startsWith("030"))
                throw new AssertionError("wheel check "+code);
        }
        brush.setColor(Color.YELLOW);dest.drawRect(1590,912,1860,1006,brush);
        if(Factory.buttons(canvas))throw new AssertionError("wrong button colour");
        brush.setColor(Color.BLACK);dest.drawRect(376,378,476,492,brush);
        if(factory.read(vision,canvas,true)!=null)throw new AssertionError("damaged spinner");
        canvas.recycle();
    }
    private void checkEntry()throws Exception{
        Bitmap source=Bitmap.createBitmap(256,144,Bitmap.Config.ARGB_8888);
        if(!Vision.flatFrame(source))throw new AssertionError("blank image");
        Canvas scene=new Canvas(source);scene.drawColor(Color.rgb(2,40,100));
        Paint paint=new Paint();paint.setColor(Color.rgb(201,194,8));
        scene.drawRect(117,0,256,144,paint);
        if(Vision.flatFrame(source))throw new AssertionError("flat threshold");
        java.nio.ByteBuffer padded=java.nio.ByteBuffer.allocate(144*1040);
        java.nio.ByteBuffer rgba=java.nio.ByteBuffer.allocate(144*1024);
        source.copyPixelsToBuffer(rgba);
        for(int i=0;i<144;i++){padded.position(i*1040);padded.put(rgba.array(),i*1024,1024);}
        padded.flip();
        Bitmap alt=FrameCopy.unpack(padded,256,144,1040,4);
        if(Vision.flatFrame(alt)||Color.red(alt.getPixel(165,80))<169||
           Color.blue(alt.getPixel(40,142))<80)throw new AssertionError("RGBA row order");
        padded.rewind();padded.limit(padded.limit()-1);
        try{FrameCopy.unpack(padded,256,144,1040,4);throw new AssertionError("partial last row");}
        catch(IllegalStateException expected){}
        alt.recycle();source.recycle();
        JSONObject p=new JSONObject("{\"width\":1920,\"height\":1080,\"lines\":[]}");
        hit(p,"账号管理",66,883);hit(p,"适龄提示",1792,125);
        hit(p,"点击换区",1360,770);hit(p,"进入游戏",1590,901);
        JSONArray lines=p.getJSONArray("lines");
        if(!Vision.titleOnly(lines,1920,1080)||Vision.titleOnly(lines,1080,1920))
            throw new AssertionError("entry geometry");
        for(String bad:new String[]{"验证码","账号登录","卡密","确认","重新连接","隐私政策","充值","进入游戏","公告","同意","切换账号"}){
            JSONObject q=new JSONObject(p.toString());hit(q,bad,895,573);
            if(Vision.titleOnly(q.getJSONArray("lines"),1920,1080))throw new AssertionError("unsafe entry "+bad);
        }
        lines.getJSONObject(3).put("score",.64);
        if(Vision.titleOnly(lines,1920,1080))throw new AssertionError("entry confidence");
        boolean blocked=false;
        try{Vision.discardMenu(lines);}catch(IllegalArgumentException ex){blocked=true;}
        if(!blocked)throw new AssertionError("standard scan must not process account screens");
    }
    private void checkGuard()throws Exception{
        JSONArray batch=new JSONArray();
        if(!Main.encodePages(batch).isEmpty())throw new AssertionError("empty batch");
        batch.put(new JSONObject().put("kind","team").put("name","line\n'\")alert(1)"));
        if(!Main.encodePages(batch).startsWith("window.onLadyFleet(JSON.parse("))throw new AssertionError("fleet batch");
        batch.put(0,new JSONObject().put("kind","stock"));
        if(!Main.encodePages(batch).startsWith("window.onLadyScan(JSON.parse("))throw new AssertionError("stock batch");
        int[] polls={0};
        int status=RunSafety.await(()->++polls[0]<3?2000:3000,()->true,1500,"测试");
        if(status!=3000||polls[0]!=3)throw new AssertionError("poll");
        long begin=android.os.SystemClock.elapsedRealtime();
        try{RunSafety.await(()->2000,()->true,70,"测试");throw new AssertionError("unbounded OCR");}
        catch(RunSafety.Ended expected){if(!expected.getMessage().contains("超时"))throw expected;}
        if(android.os.SystemClock.elapsedRealtime()-begin>1500)throw new AssertionError("slow deadline");
        polls[0]=0;
        try{RunSafety.await(()->{polls[0]++;return 1000;},()->false,10000,"测试");throw new AssertionError("hang after stop");}
        catch(RunSafety.Ended expected){if(polls[0]>0)throw new AssertionError("called after stop");}
        if(RunSafety.waitFor(()->false,30000))throw new AssertionError("wait ignored cancel");
        if(!Bath.dailyBath(true,0,0).equals("已安排自然入浴")||
            !Bath.dailyBath(false,0,0).equals("没有待入浴舰船")||
            !Bath.dailyBath(true,12,0).equals("已安排自然入浴（最早约 1970-01-01 08:12 结束）"))
            throw new AssertionError("daily bath forecast uses the observed time in Beijing");
        if(!RunSafety.result("已安排自然入浴",0).equals("已安排自然入浴")||
           !RunSafety.result("识别",3).equals("识别 · 3 页待核对"))throw new AssertionError("empty page receipts");
        if(RunSafety.stalled(12999,1000,12000)||!RunSafety.stalled(13000,1000,12000))
            throw new AssertionError("deadline boundary");
        for(int i=0;i<500;i++){
            RunSafety.Gate gate=new RunSafety.Gate();
            if(!gate.enter()||gate.enter())throw new AssertionError("double tap");
            gate.leave();
            if(!gate.enter())throw new AssertionError("retry");
        }
    }
    private void checkPortReconnect()throws Exception{
        JSONObject p=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(p,"请检查您的网络连接",794,426);hit(p,"重试",918,587);
        hit(p,"任务",1328,998);hit(p,"船坞",1548,1002);
        for(int i=0;i<4;i++)hit(p,"12345",954+201*i,19);
        Bitmap b=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Canvas canvas=new Canvas(b);Paint paint=new Paint();
            paint.setColor(Color.rgb(225,225,225));canvas.drawRect(562,350,1357,679,paint);
            paint.setColor(Color.rgb(12,117,195));canvas.drawRect(562,305,1357,342,paint);
            paint.setColor(Color.rgb(31,127,218));canvas.drawRect(859,580,1066,644,paint);
            if(Inspection.brokenPort(p,b))throw new AssertionError("missing port footer");
            hit(p,"出征",1816,1000);
            if(!Inspection.brokenPort(p,b))throw new AssertionError("known idle harbour disconnect");
            for(String s:new String[]{"重试","请检查您的网络连接","确认","登录","领取奖励","消耗","购买","掉线","任务目标","网络异常","战斗","建造","船坞","支付","新商品"}){
                JSONObject q=new JSONObject(p.toString());hit(q,s,761,494);
                if(Inspection.brokenPort(q,b))throw new AssertionError("unexpected modal content: "+s);
            }
            JSONObject conflict=new JSONObject(p.toString());hit(conflict,"领取奖励",1530,758);
            if(Inspection.brokenPort(conflict,b))throw new AssertionError("not a passive port");
            for(int i:new int[]{0,1,2,3,8}){
                JSONObject q=new JSONObject(p.toString());
                q.getJSONArray("lines").getJSONObject(i).put("score",.67);
                if(Inspection.brokenPort(q,b))throw new AssertionError("weak anchor");
                q.getJSONArray("lines").getJSONObject(i).put("score",.99).getJSONArray("box").put(0,522);
                if(Inspection.brokenPort(q,b))throw new AssertionError("displaced anchor");
            }
            paint.setColor(Color.rgb(245,128,46));canvas.drawRect(859,580,1066,644,paint);
            if(Inspection.brokenPort(p,b))throw new AssertionError("unexpected orange control");
        }finally{b.recycle();}
    }
    private void checkDaily()throws Exception{
        checkPortReconnect();
        JSONObject offline=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(offline,"主线",545,22);hit(offline,"日常",794,32);hit(offline,"周常",1044,24);
        hit(offline,"限时",1292,26);hit(offline,"请检查您的网络连接",796,431);hit(offline,"重试",918,588);
        if(Inspection.brokenList(offline))throw new AssertionError("unknown transaction");
        hit(offline,"任务目标:进行5次修理",492,760);
        if(!Inspection.brokenList(offline))throw new AssertionError("task list disconnect");
        hit(offline,"领取奖励",1520,343);
        if(Inspection.brokenList(offline))throw new AssertionError("no reward retry");
        JSONObject args=new JSONObject("{count:1,reserve:12,supply:true,repair:true,expedition:true,claim:true,"+
            "exercise:true,skipSubs:true,fleet:1,formation:'梯形阵',target:''}");
        DailyRules settings=new DailyRules(args);
        if(settings.supplyFleet!=3||new DailyRules(new JSONObject(args.toString()).put("supplyFleet",4)).supplyFleet!=4)
            throw new AssertionError("daily supply fleet");
        for(Object wrong:new Object[]{0,5,"1",true}){
            try{new DailyRules(new JSONObject(args.toString()).put("supplyFleet",wrong));throw new AssertionError("bad supply fleet");}
            catch(IllegalArgumentException expected){}
        }
        try{new DailyRules(new JSONObject(args.toString()).put("supply",false).put("supplyFleet",3));throw new AssertionError("supply not selected");}
        catch(IllegalArgumentException expected){}
        try{new DailyRules(new JSONObject(args.toString()).put("resume","旗舰"));throw new AssertionError("mixed recovery");}
        catch(IllegalArgumentException expected){}
        JSONObject resume=new JSONObject(args.toString()).put("resume","旗舰").put("count",0)
                .put("supply",false).put("repair",false).put("claim",false).put("expedition",false);
        if(!new DailyRules(resume).resume.equals("旗舰"))throw new AssertionError("only finish the current match");
        JSONObject change=new JSONObject(args.toString()).put("refreshSubs",true);
        if(settings.refreshSubs||!new DailyRules(change).refreshSubs||
           !new DailyRules(new JSONObject(change.toString()).put("supplyFleet",4)).refreshSubs)
            throw new AssertionError("only approved changes");
        for(JSONObject invalid:new JSONObject[]{
            new JSONObject(change.toString()).put("exercise",false),new JSONObject(change.toString()).put("skipSubs",false),
            new JSONObject(change.toString()).put("refreshSubs",1),new JSONObject(resume.toString()).put("refreshSubs",true),
            new JSONObject(change.toString()).put("refreshSubs","true"),new JSONObject(change.toString()).put("gems",true)}){
            try{new DailyRules(invalid);throw new AssertionError("disallowed change option");}
            catch(IllegalArgumentException expected){}
        }
        for(String key:new String[]{"fastBudget","exitGame","gems","develop","mail","extra","target"}){
            try{new DailyRules(new JSONObject(args.toString()).put(key,false));throw new AssertionError(key);}
            catch(IllegalArgumentException expected){}
        }
        for(Object n:new Object[]{-1,2,4,5,3.5,"3",true}){
            try{new DailyRules(new JSONObject(args.toString()).put("count",n));throw new AssertionError("bad cap");}
            catch(IllegalArgumentException expected){}
        }
        JSONObject q=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(q,"让港区更热闹",494,690);hit(q,"任务目标:进行12次建造",494,770);
        hit(q,"任务完成度：",1478,704);hit(q,"0％",1650,700);
        hit(q,"舰队休整",494,148);hit(q,"任务目标:进行5次修理",496,230);
        hit(q,"任务完成度:",1478,164);hit(q,"60%",1648,158);
        DailyRules.Goals goals=new DailyRules.Goals();
        goals.add(q);goals.add(q);
        if(goals.builds()!=12||goals.due("repair")!=2||goals.due("supply")!=0||goals.expeditions())
            throw new AssertionError("progress must be exact");
        JSONObject changed=new JSONObject(q.toString());
        changed.getJSONArray("lines").getJSONObject(3).put("text","100%");
        goals.add(changed);
        if(goals.builds()!=0)throw new AssertionError("ambiguous progress");
        JSONObject firstTrip=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(firstTrip,"击退敌军舰队",494,148);hit(firstTrip,"任务目标:舰队出征，获得一次胜利",496,230);
        if(!"d_first".equals(Daily.firstClaim("击退敌军舰队\n任务目标:舰队出征，获得一次胜利"))||
            !"d_first".equals(Daily.firstClaim("击退敌军舰队\n任务目标：舰队出征，获得"))||
            !"d_exercise".equals(Daily.firstClaim("常规［演习］\n任务目标：获得1次舰队演习胜利"))||
            Daily.firstClaim("击退敌军舰队10次\n任务目标:舰队出征，获得10次战斗胜利")!=null||
            Daily.firstClaim("常规[演习]\n任务目标:获得3次舰队演习胜利")!=null)
            throw new AssertionError("only verified first-win receipts");
        if(!"quest:d_repair:5".equals(Daily.taskReceipt("day","舰队休整\n任务目标：进行5次修理"))||
           !"quest:d_wins:10".equals(Daily.taskReceipt("day","击退敌军舰队10次\n任务目标:舰队出征，获得10次战斗胜利"))||
           !"quest:d_exercise2:3".equals(Daily.taskReceipt("day","胜利的滋味\n任务目标:获得3次舰队演习胜利"))||
           !"quest:w_expedition:50".equals(Daily.taskReceipt("week","大规模远征作战\n任务目标:进行50次远征"))||
           Daily.taskReceipt("day","舰队休整\n任务目标:进行4次修理")!=null||
           Daily.taskReceipt("day","舰队休整\n任务目标:进行5次修理\n确认")!=null||
           Daily.taskReceipt("day","胜利的滋味\n任务目标:获得1次舰队演习胜利")!=null||
           Daily.taskReceipt("week","舰队休整\n任务目标:进行5次修理")!=null||
           Daily.taskReceipt("events","让港区更热闹\n任务目标:进行12次建造")!=null)
            throw new AssertionError("fixed task receipts require matching tab, name and objective");
        hit(firstTrip,"任务完成度:",1478,164);hit(firstTrip,"0%",1648,158);
        DailyRules.Goals cold=new DailyRules.Goals();
        if(!cold.skipReason("repair").contains("未读到")||cold.checkAfterClaim(true,true))throw new AssertionError("unknown prerequisite");
        cold.add(firstTrip);
        if(!cold.skipReason("supply").contains("出征首胜")||cold.checkAfterClaim(true,true))throw new AssertionError("need first sortie");
        firstTrip.getJSONArray("lines").remove(3);firstTrip.getJSONArray("lines").remove(2);
        hit(firstTrip,"领取奖励",1530,304);
        DailyRules.Goals readyFirst=new DailyRules.Goals();
        readyFirst.add(firstTrip);
        if(!readyFirst.checkAfterClaim(true,false)||!readyFirst.checkAfterClaim(false,true)||readyFirst.checkAfterClaim(false,false))
            throw new AssertionError("new objectives only after claiming first victory");
        readyFirst.add(q);
        if(readyFirst.checkAfterClaim(false,true))throw new AssertionError("repair already visible");
        cold.add(firstTrip);
        if(cold.checkAfterClaim(true,true)||cold.due("first")!=0)throw new AssertionError("first victory conflict");
        DailyRules.Goals[] practice=new DailyRules.Goals[4];
        for(int i=0;i<4;i++){
            JSONObject win=new JSONObject("{width:1920,height:1080,lines:[]}");
            hit(win,"胜利的滋味",494,148);hit(win,"任务目标:获得3次舰队演习胜利",496,230);
            hit(win,"任务完成度:",1478,164);hit(win,(i*100/3)+"%",1648,158);
            practice[i]=new DailyRules.Goals();
            practice[i].add(win);
            if(practice[i].practice()!=3-i)throw new AssertionError("practice budget");
        }
        if(!practice[0].anotherWin(practice[1])||!practice[1].anotherWin(practice[2])||
           practice[0].anotherWin(practice[0])||practice[0].anotherWin(practice[2])||
           practice[1].anotherWin(practice[0])||practice[2].anotherWin(practice[3])||
           practice[0].anotherWin(goals))throw new AssertionError("challenge only on a verified win");
        JSONObject firstWin=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(firstWin,"常规[演习]",494,148);hit(firstWin,"任务目标:获得1次舰队演习胜利",496,230);
        hit(firstWin,"任务完成度:",1478,164);hit(firstWin,"0%",1648,158);
        goals.add(firstWin);
        if(goals.practice()!=1||goals.anotherWin(practice[2]))throw new AssertionError("first win only");
        if(!goals.nextPractice(practice[0],true,true)||!goals.nextPractice(practice[1],true,true)||
            goals.nextPractice(practice[0],true,false)||goals.nextPractice(practice[0],false,true)||
            goals.nextPractice(practice[3],true,true)||goals.nextPractice(goals,true,true)||
            practice[0].nextPractice(practice[1],true,true)||cold.nextPractice(practice[0],true,true))
            throw new AssertionError("exercise follow-up needs both opt-ins, confirmed claim and newly visible target");
        firstWin.getJSONArray("lines").getJSONObject(3).put("text","100%");goals.add(firstWin);
        if(goals.practice()!=0||goals.nextPractice(practice[0],true,true))throw new AssertionError("conflicting practice reads");
        JSONObject prize=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(prize,"大获全胜",488,141);
        hit(prize,"任务目标:获得20次胜利",496,230);
        hit(prize,"前往",1628,307);
        if(new DailyPage(prize).prize()!=null)throw new AssertionError("never claim a go-to");
        prize.getJSONArray("lines").remove(2);
        hit(prize,"领取奖励",1582,307);
        DailyPage.Candidate candidate=new DailyPage(prize).prize();
        if(candidate==null||candidate.y!=335||candidate.x!=1680)
            throw new AssertionError("explicit reward");
        for(String danger:new String[]{"前往","领取奖励","领取需要消耗","购买","重试","邮件","是否","立刻完成"}){
            JSONObject unsure=new JSONObject(prize.toString());
            hit(unsure,danger,1581,308);
            if(new DailyPage(unsure).prize()!=null)throw new AssertionError("claim overlap "+danger);
        }
        checkTaskReceipt();
        if(!Daily.suitable(Arrays.asList("战列","雷巡","航母","驱逐","轻巡","重巡"),true)||
            Daily.suitable(Arrays.asList("战列","潜艇","航母","驱逐","轻巡","重巡"),true)||
            Daily.suitable(Arrays.asList("战列","空位","空位","空位","空位","待核对"),false)||
            Daily.suitable(Arrays.asList("战列","航母"),true)||
            Daily.suitable(Collections.nCopies(6,"潜艇"),true)||!Daily.suitable(Collections.nCopies(6,"潜艇"),false)||
            Daily.suitable(Collections.nCopies(6,"空位"),false))throw new AssertionError("opponent filter");
        if(!"CC(AC)".equals(Arena.classShape("战列（E国）"))||
            !"CC(d??)".equals(Arena.classShape("潜艇(9.-)")))throw new AssertionError("class diagnostics hide text");
        JSONObject enemy=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(enemy,"演习",550,21);hit(enemy,"对手舰队详情",142,242);
        hit(enemy,"驻防舰队",556,768);hit(enemy,"刷新",1316,768);hit(enemy,"挑战",1582,768);
        hit(enemy,"挑战",1572,194);hit(enemy,"挑战",1568,859);
        for(int k=0;k<6;k++)hit(enemy,new String[]{"驱逐(国)","战列(国)","防驱(国)","战列(国)","雷巡(国)","战列(国)"}[k],550+205*k,617);
        if(!Daily.suitable(Arena.opponent(new DailyPage(enemy)),true))throw new AssertionError("six surface types");
        DailyPage surfaceOnly=new DailyPage(enemy);
        if(!Arena.skip(surfaceOnly,surfaceOnly,true).isEmpty())throw new AssertionError("eligible opponent");
        JSONObject suffix=new JSONObject(enemy.toString());
        suffix.getJSONArray("lines").getJSONObject(9).put("text","防驱国)").put("score",.87)
            .put("box",new JSONArray(new int[]{962,623,134,37}));
        for(String wrong:new String[]{"战巡","潜艇","空位","","防驱国","防驱(国)"}){
            if(Arena.confirmSurface(new DailyPage(suffix),2,"防驱",wrong)!=null)
                throw new AssertionError("different class or unconfirmed suffix");
        }
        if(!"战列".equals(Arena.concordance("战列",null,"战列"))||
           !"战列".equals(Arena.concordance(null,"战列","战列"))||
           !"战列".equals(Arena.concordance("战列","战列",null)))
            throw new AssertionError("two actual class readings");
        for(String[] triple:new String[][]{{null,null,"战列"},{"战列",null,null},{"战列","潜艇","战列"},
            {"战列","战列","潜艇"},{"潜艇",null,"潜艇"},{"战列","轻巡",null},{"",null,""}})
            if(Arena.concordance(triple[0],triple[1],triple[2])!=null)throw new AssertionError("class ambiguity");
        DailyPage fixed=Arena.confirmSurface(new DailyPage(suffix),2,"防驱","防驱");
        if(fixed==null||!Arena.skip(surfaceOnly,fixed,true).isEmpty()||Arena.opponent(new DailyPage(suffix))!=null)
            throw new AssertionError("class must match two independent strips and not change the source");
        for(String bad:new String[]{"潜艇国)","防驱潜)","防驱(潜艇)","战巡国)","潜母","炮潜","防驱战列"}){
            JSONObject unsafe=new JSONObject(suffix.toString());
            unsafe.getJSONArray("lines").getJSONObject(9).put("text",bad);
            if(Arena.confirmSurface(new DailyPage(unsafe),2,"防驱","防驱")!=null)
                throw new AssertionError("possible conflicting class");
        }
        JSONObject overlapped=new JSONObject(enemy.toString());
        overlapped.getJSONArray("lines").getJSONObject(9).put("text","防驱（E国）").put("score",.78)
            .put("box",new JSONArray(new int[]{960,619,138,37}));
        hit(overlapped,"11",980,631);
        JSONObject noise=overlapped.getJSONArray("lines").getJSONObject(13);
        noise.put("score",.73).put("box",new JSONArray(new int[]{980,631,22,18}));
        DailyPage confirmed=Arena.confirmSurface(new DailyPage(overlapped),2,"防驱","防驱");
        if(confirmed==null||!Arena.skip(surfaceOnly,confirmed,true).isEmpty())throw new AssertionError("ink inside a known label");
        noise.put("score",.97);
        if(Arena.confirmSurface(new DailyPage(overlapped),2,"防驱","防驱")!=null)throw new AssertionError("real duplicate");
        noise.put("text","潜艇").put("score",.42);
        if(Arena.confirmSurface(new DailyPage(overlapped),2,"防驱","防驱")!=null)throw new AssertionError("weak submarine cue");
        hit(suffix,"消耗",867,650);
        if(Arena.confirmSurface(new DailyPage(suffix),2,"防驱","防驱")!=null)throw new AssertionError("unsafe opponent prompt");
        for(int k=0;k<6;k++){
            JSONObject sub=new JSONObject(enemy.toString());
            sub.getJSONArray("lines").getJSONObject(7+k).put("text","潜艇（国）");
            if(Daily.suitable(Arena.opponent(new DailyPage(sub)),true)||
               !Daily.suitable(Arena.opponent(new DailyPage(sub)),false))throw new AssertionError("sub position "+k);
            DailyPage withSub=new DailyPage(sub);
            JSONObject counted=new JSONObject(sub.toString());
            hit(counted,"剩余次数：2",1008,765);
            DailyPage countedSub=new DailyPage(counted);
            JSONObject replacement=new JSONObject(enemy.toString());
            hit(replacement,"剩余次数：1",1008,765);
            DailyPage rolled=new DailyPage(replacement);
            if(k==0)checkPracticeChange(args,countedSub,rolled);
            if(Arena.remaining(withSub,withSub)!=-1||Arena.remaining(countedSub,countedSub)!=2||
                Arena.remaining(countedSub,rolled)!=-1||Arena.remaining(rolled,rolled)!=1||
                !Arena.skip(rolled,rolled,true).isEmpty())throw new AssertionError("refresh counter pair");
            for(String danger:new String[]{"购买","花费","消耗","确定","是否刷新","钻石","刷新","充值","扣费","重置","价格","使用道具","×10"}){
                JSONObject bad=new JSONObject(counted.toString());
                hit(bad,danger,1340,798);
                DailyPage unsafe=new DailyPage(bad);
                if(Arena.remaining(unsafe,unsafe)!=-1||Arena.remaining(countedSub,unsafe)!=-1)
                    throw new AssertionError("unsafe change "+danger);
            }
            if(!Arena.skip(withSub,withSub,true).equals("含潜艇")||!Arena.skip(withSub,withSub,false).isEmpty()||
               !Arena.skip(withSub,surfaceOnly,true).equals("前后不一致"))
                throw new AssertionError("incorrect submarine reason "+k);
            sub.getJSONArray("lines").remove(7+k);
            if(!Arena.skip(new DailyPage(sub),new DailyPage(sub),true).equals("舰种不清"))
                throw new AssertionError("unreadable is not blank "+k);
            if(Daily.suitable(Arena.opponent(new DailyPage(sub)),false))throw new AssertionError("unknown enemy "+k);
        }
        hit(enemy,"轻巡",551,620);
        if(Daily.suitable(Arena.opponent(new DailyPage(enemy)),true))throw new AssertionError("ambiguous enemy");
        checkPracticeList();
        checkPracticePages();
        JSONObject voyageReport=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(voyageReport,"远征完成",844,43);
        hit(voyageReport,"升级剩余经验",686,244);
        hit(voyageReport,"+45",722,174);
        hit(voyageReport,"获得资源:",984,152);
        hit(voyageReport,"获得道具:",984,444);
        hit(voyageReport,"快速修理工具",1018,669);
        hit(voyageReport,"远征成功！",1200,412);
        hit(voyageReport,"点击继续..",1648,974);
        DailyPage complete=new DailyPage(voyageReport);
        if(!Voyages.summary(complete)||complete.plain()||Voyages.memberXP(complete)!=45)throw new AssertionError("reward item");
        for(String word:new String[]{"快速修理工具","使用快速修理工具","确定","钻石","重试","取消","支付"}){
            JSONObject unsafeReport=new JSONObject(voyageReport.toString());
            hit(unsafeReport,word,903,508);
            if(Voyages.summary(new DailyPage(unsafeReport)))throw new AssertionError("ambiguous voyage reward");
        }
        Voyages trips=new Voyages(getTargetContext());
        JSONObject sea=new JSONObject("{width:1920,height:1080,lines:[]}");
        int topX=300;
        for(String tab:new String[]{"出征","演习","远征","战役","决战"}){hit(sea,tab,topX,22);topX+=248;}
        for(int j=0;j<3;j++){
            hit(sea,"第"+"一二三".charAt(j)+"章",128,147+j*147);
            hit(sea,new String[]{"舰炮演练","作战演练","近海巡逻"}[j],512,170+j*214);
            hit(sea,"派遣舰队",590,252+j*214);
        }
        hit(sea,"已完成",1352,390);
        hit(sea,"收获奖励",1661,483);
        DailyPage missing=new DailyPage(sea);
        if(trips.chapter(missing)!=1||trips.reward(missing,1,1))throw new AssertionError("return needs clock");
        hit(sea,"00:00:00",1603,380);
        DailyPage returned=new DailyPage(sea);
        if(!trips.reward(returned,1,1)||trips.reward(returned,2,1)||trips.reward(returned,1,0))
            throw new AssertionError("expedition route match");
        JSONObject covered=new JSONObject(sea.toString());
        covered.getJSONArray("lines").remove(5);
        hit(covered,"停止",47,566);
        if(!trips.reward(new DailyPage(covered),1,1))throw new AssertionError("three route names verify covered chapter");
        covered.getJSONArray("lines").remove(5);
        if(trips.reward(new DailyPage(covered),1,1))throw new AssertionError("no guessing an unlabelled chapter");
        JSONObject going=new JSONObject(sea.toString());
        JSONArray l=going.getJSONArray("lines");
        for(int j=0;j<3;j++)l.remove(l.length()-1);
        hit(going,"远征取消",1624,476);
        hit(going,"远征中...",1404,395);
        hit(going,"00:29:43",1606,389);
        if(!trips.departed(new DailyPage(going),1,1)||trips.reward(new DailyPage(going),1,1))
            throw new AssertionError("dotted active expedition");
        JSONObject nextArrival=new JSONObject("{width:1920,height:1080,lines:[]}");
        topX=300;
        for(String tab:new String[]{"出征","演习","远征","战役","决战"}){hit(nextArrival,tab,topX,22);topX+=248;}
        for(int j=0;j<3;j++){
            hit(nextArrival,"第"+"一二三".charAt(j)+"章",118,441+j*128);
            hit(nextArrival,new String[]{"护航任务","远航训练","编队演习"}[j],512,170+j*214);
            if(j>0)hit(nextArrival,"派遣舰队",1661,269+j*214);
        }
        hit(nextArrival,"已完成",1352,176);
        hit(nextArrival,"00:00:00",1603,166);
        hit(nextArrival,"收获奖励",1661,269);
        DailyPage jumped=new DailyPage(nextArrival),startedTrip=new DailyPage(going);
        // After renewing 1-2 the active sheet can move to chapter two.
        // Its chapter-one label now sits under the normal stop panel.
        JSONObject obscured=new JSONObject(nextArrival.toString());
        obscured.getJSONArray("lines").remove(5);
        hit(obscured,"回查1-2",21,464);
        DailyPage coveredFirst=new DailyPage(obscured);
        if(trips.chapter(coveredFirst)!=2||Voyages.nextLabel(coveredFirst,2,1)!=-1||
           Voyages.nextLabel(jumped,2,1)!=1||Voyages.label(jumped,1)!=462)
            throw new AssertionError("never tap an invisible chapter");
        for(int width:new int[]{1280,1600,1920,2560}){
            int left=Voyages.panelX(width);
            if(left<=width*800/1920||left+width*270/1920>=width*1210/1920)
                throw new AssertionError("keep voyage titles and countdowns clear");
        }
        JSONObject later=new JSONObject(going.toString());
        JSONArray laterRows=later.getJSONArray("lines");
        laterRows.getJSONObject(laterRows.length()-1).put("text","00:29:37");
        DailyPage laterTrip=new DailyPage(later);
        if(!trips.relaunched(startedTrip,laterTrip,1,1)||trips.relaunched(laterTrip,startedTrip,1,1))
            throw new AssertionError("countdown direction");
        if(!trips.autoJump(jumped,jumped,1)||trips.autoJump(jumped,jumped,2)||trips.autoJump(jumped,returned,1)||
           trips.relaunched(jumped,jumped,1,1)||!trips.relaunched(startedTrip,startedTrip,1,1)||
           trips.relaunched(returned,startedTrip,1,1))throw new AssertionError("verify original voyage after chapter jump");
        hit(nextArrival,"确认",628,637);
        if(trips.autoJump(jumped,new DailyPage(nextArrival),1))throw new AssertionError("unexpected overlay after voyage");
        hit(going,"收获奖励",1664,484);
        if(trips.departed(new DailyPage(going),1,1))throw new AssertionError("conflicting expedition status");
        hit(sea,"确认",628,637);
        if(trips.reward(new DailyPage(sea),1,1))throw new AssertionError("voyage overlay");
        JSONObject restart=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(restart,"继续远征",761,241);hit(restart,"是否使用该编队继续远征？",650,377);
        hit(restart,"取消",1110,627);hit(restart,"确认",678,630);
        if(!Voyages.continuation(new DailyPage(restart)))throw new AssertionError("same team");
        hit(restart,"停止",38,568);
        if(!Voyages.continuation(new DailyPage(restart)))throw new AssertionError("assistant stop button");
        JSONObject conflict=new JSONObject(restart.toString());
        hit(conflict,"停止",610,360);
        if(Voyages.continuation(new DailyPage(conflict)))throw new AssertionError("blocking gesture");
        hit(restart,"消耗",790,444);
        if(Voyages.continuation(new DailyPage(restart)))throw new AssertionError("paid voyage");
        DailyRules.Goals absent=new DailyRules.Goals();
        hit(q,"10%",1644,703);
        absent.add(q);
        if(absent.builds()!=0)throw new AssertionError("ambiguous percentage");
        android.content.SharedPreferences db=getTargetContext().getSharedPreferences("synthetic-round",0);
        db.edit().clear().commit();
        DailyRules.Book book=new DailyRules.Book(settings,db);
        if(book.allowed(15,12)!=1||book.allowed(12,12)!=0||book.allowed(13,12)!=1||
           book.allowed(15,1)!=1||book.allowed(15,0)!=0)throw new AssertionError("reserves");
        int[] before={15,2,50};
        if(!"open".equals(Main.orderState(db))||Main.orderBalance(db)!=-1)throw new AssertionError("new session");
        db.edit().putInt("orderBalance",90).commit();
        book.beforeTap(before,12);
        if(!"pending".equals(Main.orderState(db))||Main.orderBalance(db)!=-1)throw new AssertionError("pending ledger");
        book=new DailyRules.Book(settings,db);
        if(book.allowed(15,12)!=0||book.reconcile(new int[]{15,2,50})||book.reconcile(new int[]{14,1,50})||
           book.reconcile(new int[]{14,2,49})||!book.reconcile(new int[]{14,2,50})||book.allowed(30,12)!=0)
            throw new AssertionError("restart or fast item");
        if(!Factory.LOW.equals(Factory.recipe(getTargetContext(),"U-505"))||
            !"120030120030".equals(Factory.recipe(getTargetContext(),"U-96")))throw new AssertionError("recipe");
        try{Factory.recipe(getTargetContext(),"unknown");throw new AssertionError("unknown build");}
        catch(IllegalArgumentException expected){}
        for(String key:new String[]{"target","formation","fleet","skipSubs","exercise"}){
            try{new DailyRules(new JSONObject(args.toString()).put(key,""));if(!key.equals("target"))throw new AssertionError("bad plan");}
            catch(IllegalArgumentException expected){}
        }
        if(DailyRules.waitMinutes(new JSONObject("{minutes:30}"))!=30)throw new AssertionError("wait");
        for(String bad:new String[]{"{minutes:0}","{minutes:30,fast:true}","{minutes:'30'}","{minutes:2400}"}){
            try{DailyRules.waitMinutes(new JSONObject(bad));throw new AssertionError("bad wait session");}
            catch(IllegalArgumentException expected){}
        }
        if(!"sent".equals(Main.orderState(db))||Main.orderBalance(db)!=14)throw new AssertionError("receipt on restart");
        if(new DailyRules.Book(settings,db).allowed(100,12)!=0)throw new AssertionError("daily limit lost");
        db.edit().putLong("day",Main.dailyDate()-1).commit();
        if(Main.orderBalance(db)!=-1)throw new AssertionError("yesterday's balance");
    }
    private void checkTour()throws Exception{
        Inspection i=new Inspection(getTargetContext());
        JSONObject p=new JSONObject("{\"width\":1920,\"height\":1080,\"lines\":[]}");
        hit(p,"任务",1328,996);hit(p,"船坞",1541,998);hit(p,"出征",1810,998);
        for(int x:new int[]{956,1144,1358,1556})hit(p,"130.9K",x,18);
        hit(p,"特定用户名",42,20);
        if(i.action("resources",p)[0]!=997||i.action("quests",p)[0]!=1358||
            i.action("scroll",p)!=null||i.action("claim",p)!=null)throw new AssertionError("tour ports");
        JSONObject side=new JSONObject(p.toString());
        hit(side,"商城",100,63);hit(side,"活动",102,208);hit(side,"建造",102,345);
        hit(side,"图鉴",100,619);hit(side,"好友",100,762);
        if(i.action("yardPanel",side)[0]!=152||i.action("enterYard",side)!=null)
            throw new AssertionError("inventory sidebar");
        hit(side,"建造",730,375);hit(side,"特别船坞",696,488);
        if(i.action("enterYard",side)[0]!=780||i.action("yardPanel",side)!=null||
            i.action("closeMenu",side)[0]!=73)throw new AssertionError("inventory submenu");
        for(String op:new String[]{"建造","开发"}){
            JSONObject yard=new JSONObject().put("width",1920).put("height",1080).put("lines",new JSONArray());
            int x=300;
            for(String tab:new String[]{"建造","解装","开发","废弃"}){hit(yard,tab,x,20);x+=248;}
            hit(yard,"32",1318,122);hit(yard,"14",1530,128);hit(yard,"270",1738,121);
            hit(yard,"点击开始"+op,1464,232);hit(yard,"开始"+op,1506,320);hit(yard,"未开放",1516,692);
            boolean build=op.equals("建造");
            if(build&&i.blueprintCount(yard)!=32)throw new AssertionError("blueprint slot");
            String step=build?"develop":"buildTab";
            if(i.action(step,yard)[0]!=(build?837:343)||i.action(build?"buildTab":"develop",yard)!=null||
               i.action("startBuild",yard)!=null||i.cleaned(build?"shipStock":"gearStock",yard).getJSONArray("lines").length()!=8)
                throw new AssertionError("read inventory only");
            JSONObject badge=new JSONObject(yard.toString());
            JSONObject tab=badge.getJSONArray("lines").getJSONObject(0);
            tab.put("text","建造完成").put("box",new JSONArray(new int[]{294,1,210,68}));
            hit(badge,op+"完成",1504,526);
            if(i.action(step,badge)==null||i.action("startBuild",badge)!=null||
               i.cleaned(build?"shipStock":"gearStock",badge).getJSONArray("lines").length()!=8||
               !tab.getString("text").equals("建造完成"))throw new AssertionError("badge is read only");
            tab.put("score",.80);
            if(i.action(step,badge)!=null)throw new AssertionError("weak tab badge");
            if(build){
                JSONObject reread=new JSONObject(badge.toString());
                Inspection.confirmYardTab(reread,"开发");
                if(i.action(step,reread)!=null)throw new AssertionError("mismatched isolated tab");
                Inspection.confirmYardTab(reread,"建造");
                if(i.action(step,reread)==null)throw new AssertionError("isolated tab with completion proof");
                hit(reread,"取消",500,445);
                if(i.action(step,reread)!=null)throw new AssertionError("tab cannot hide popup");
            }
            tab.put("score",.98).put("text","建造完成并领取");
            if(i.action(step,badge)!=null)throw new AssertionError("ambiguous tab badge");
            hit(yard,"点击开始"+op,802,460);
            if(i.action(step,yard)!=null)throw new AssertionError("misplaced station prompt");
        }
        hit(p,"资源产量",960,94);
        for(int n=0;n<4;n++)hit(p,"52607/61000",1216,86+60*n);
        if(i.action("resources",p)!=null||i.action("closeResources",p)==null||
            i.cleaned("stock",p).getJSONArray("lines").length()!=5)throw new AssertionError("tour stocks");
        hit(p,"购买",500,190);
        if(i.action("closeResources",p)!=null)throw new AssertionError("tour blocked");
        p=new JSONObject("{\"width\":1920,\"height\":1080,\"lines\":[]}");
        int j=0;
        for(String t:new String[]{"全部","主线","日常","周常","限时"})hit(p,t,300+248*j++,20);
        for(int n=0;n<3;n++){
            hit(p,"任务目标:进行5次修理",496,229+270*n);hit(p,"任务完成度:",1472,164+270*n);
            hit(p,"奖励",188,310+270*n);hit(p,"1",392,318+270*n);
        }
        if(i.action("scroll",p)[4]!=957||i.action("events",p)[0]!=1342||
            i.cleaned("quests",p).getJSONArray("lines").length()!=12)throw new AssertionError("tour tasks");
        JSONObject clipped=new JSONObject("{width:1920,height:1080,lines:[]}");
        int index=0;
        for(String t:new String[]{"全部","主线","日常","周常","限时"})hit(clipped,t,300+248*index++,20);
        for(int n=0;n<3;n++){
            hit(clipped,"任务目标:完成3次远征",496,156+n*270);
            hit(clipped,"任务完成度：",1476,359+n*270);
            hit(clipped,"前往",1628,226+n*270);
        }
        if(i.action("scroll",clipped)==null||new DailyPage(clipped).prize()!=null||
           !i.sameScroll(clipped,clipped)||i.sameScroll(p,clipped))throw new AssertionError("clipped daily list");
        for(int k=5;k<8;k++){
            JSONObject moved=new JSONObject(clipped.toString());
            JSONArray xy=moved.getJSONArray("lines").getJSONObject(k).getJSONArray("box");
            xy.put(1,xy.getInt(1)+53);
            if(i.action("scroll",moved)!=null||i.sameScroll(clipped,moved))throw new AssertionError("mismatched task columns");
        }
        hit(clipped,"领取奖励",1570,284);
        if(i.action("scroll",clipped)!=null)throw new AssertionError("never consider a clipped claim");
        p=new JSONObject().put("width",1920).put("height",1080).put("lines",new JSONArray());
        j=0;
        for(String t:new String[]{"出征","演习","远征","战役","决战"})hit(p,t,300+248*j++,20);
        hit(p,"重置",1706,130);
        j=0;
        for(String t:new String[]{"驱逐","巡洋","战列","航母","潜艇"}){
            hit(p,t+"改造核心",182+366*j,822);hit(p,"5/8",317+368*j++,900);
        }
        hit(p,"当连续消耗七次战役挑战次数都没有获得核心时，第八次挑战成功必定获得一个改造核心",52,988);
        if(i.action("backFromBattle",p)==null||i.cleaned("battle",p).toString().contains("消耗"))
            throw new AssertionError("battle explanation");
        hit(p,"战役挑战次数会在每日0：00刷新，每日可使用钻石重置一次",52,988);
        int[] back=i.action("backFromBattle",p);
        if(back==null||back[0]!=61||back[1]!=57)throw new AssertionError("footer can only return");
        hit(p,"消耗资源",52,988);
        if(i.action("backFromBattle",p)!=null)throw new AssertionError("battle blocked");
    }
    private void checkPracticePages()throws Exception{
        JSONObject page=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(page,"出征准备",163,27);hit(page,"开始出征",1585,978);hit(page,"自动补给",131,981);
        hit(page,"综合战力",256,821);hit(page,"综合战力",1480,176);
        hit(page,"快速补给",515,825);hit(page,"快速修理",753,825);hit(page,"装备预览",1010,822);
        for(int i=0;i<4;i++)hit(page,(i+1)+"队",178+i*235,145);
        for(int i=0;i<6;i++){hit(page,"战列(国)",90+i*223,570);hit(page,"LV."+(60+i),99+i*223,608);}
        DailyPage ready=new DailyPage(page);
        if(!Arena.prepPage(ready)||Arena.layout(ready)==null)throw new AssertionError("prepared");
        page.getJSONArray("lines").getJSONObject(13).put("text","ＬＶ．１０３★");
        if(Arena.layout(new DailyPage(page))==null)throw new AssertionError("level near star");
        page.getJSONArray("lines").getJSONObject(13).put("text","LV.121");
        if(Arena.layout(new DailyPage(page))!=null)throw new AssertionError("invalid level");
        page.getJSONArray("lines").getJSONObject(13).put("text","LV.61");
        hit(page,"快速修理",784,529);
        if(Arena.prepPage(new DailyPage(page)))throw new AssertionError("quick dialog");
        page.getJSONArray("lines").remove(page.getJSONArray("lines").length()-1);
        hit(page,"大破",633,573);
        if(Arena.prepPage(new DailyPage(page)))throw new AssertionError("danger");
        JSONObject start=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(start,"开始战斗",1587,967);hit(start,"敌方舰队",885,240);hit(start,"撤退",1329,975);
        hit(start,"单纵阵",1033,236);
        if(!Arena.encounter(new DailyPage(start)))throw new AssertionError("confirmed exercise");
        hit(start,"使用道具",1030,542);
        if(Arena.encounter(new DailyPage(start)))throw new AssertionError("blocked expense");
        JSONObject choose=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(choose,"选择阵型",1155,44);
        int y=233;
        for(String name:new String[]{"单纵阵","复纵阵","轮型阵","梯形阵","单横阵"}){
            hit(choose,name,1674,y);y+=150;
        }
        if(Arena.formation(new DailyPage(choose),"梯形阵")!=683)throw new AssertionError("selected formation");
        hit(choose,"降低被锁定舰船的回避。",1142,813);
        if(Arena.formation(new DailyPage(choose),"梯形阵")!=683)throw new AssertionError("description vs lock screen");
        for(String description:new String[]{"幅降低被锁定舰船的回避。","大幅降低被锁定舰船的回避。","降低被锁定舰船的回避",
                "护卫舰将锁定正面的舰","锁定正面的舰船，大幅降低被锁定舰船的回避","，大幅降低被锁定舰船的回避。"}){
            choose.getJSONArray("lines").getJSONObject(6).put("text",description);
            if(Arena.formation(new DailyPage(choose),"梯形阵")!=683)throw new AssertionError("truncated prefix");
        }
        JSONObject direct=new JSONObject(choose.toString());
        direct.getJSONArray("lines").getJSONObject(0).put("box",new JSONArray(new int[]{1720,77,164,38}));
        if(Arena.direct(new DailyPage(direct),"梯形阵"))throw new AssertionError("direct formation without legends");
        hit(direct,"适合炮击战的阵型",1235,204);hit(direct,"反潜用阵型",1118,929);
        if(!Arena.direct(new DailyPage(direct),"梯形阵"))throw new AssertionError("formation without encounter");
        JSONObject clipped=new JSONObject(direct.toString());
        hit(clipped,"装备防空机炮的护卫舰可以使用防空弹幕",1174,627);
        clipped.getJSONArray("lines").getJSONObject(6).put("text","被锁定舰");
        if(Arena.direct(new DailyPage(clipped),"梯形阵")||!Arena.legendMoving(new DailyPage(clipped)))
            throw new AssertionError("short moving legend can only be observed");
        JSONObject sliding=new JSONObject(clipped.toString());
        sliding.getJSONArray("lines").getJSONObject(6).put("text","丨被锁定舰");
        if(Arena.direct(new DailyPage(sliding),"梯形阵")||!Arena.legendMoving(new DailyPage(sliding)))
            throw new AssertionError("moving separator can only request another frame");
        for(String unsafe:new String[]{"丨锁定","锁定购买","护卫舰锁定确认","已锁定","锁定舰队","被锁定舰删除"}){
            sliding.getJSONArray("lines").getJSONObject(6).put("text",unsafe);
            if(Arena.legendMoving(new DailyPage(sliding))||Arena.direct(new DailyPage(sliding),"梯形阵"))
                throw new AssertionError("foreign text over a legend");
        }
        for(String label:new String[]{"是否","支付","大破","中破","锁定","购买","使用道具","2-6 北方地区","网络","确认"}){
            JSONObject foreign=new JSONObject(clipped.toString());hit(foreign,label,900,460);
            if(Arena.legendMoving(new DailyPage(foreign)))throw new AssertionError("unsafe wait after "+label);
        }
        for(String label:new String[]{"2-5|测试海域","使用道具","修理","大破","中破","迂回","战役","是否","撤退","损管","开始战斗","确认"}){
            JSONObject foreign=new JSONObject(direct.toString());hit(foreign,label,901,53);
            if(Arena.direct(new DailyPage(foreign),"梯形阵"))throw new AssertionError("foreign formation "+label);
        }
        JSONObject badSlot=new JSONObject(choose.toString());
        badSlot.getJSONArray("lines").getJSONObject(6).put("box",new JSONArray(new int[]{433,87,220,32}));
        if(Arena.formation(new DailyPage(badSlot),"单纵阵")!=-1)throw new AssertionError("misplaced lock text");
        JSONObject select=new JSONObject(choose.toString());
        hit(select,"2-5|深海前哨核心地区",838,37);hit(select,"测试舰",140,541);
        hit(select,"请制定作战方案，司令官。",128,593);
        if(!SeaBattle.flagship(new DailyPage(select),"2-5","测试舰")||SeaBattle.flagship(new DailyPage(select),"2-5","改舰")||
            SeaBattle.flagship(new DailyPage(select),"2-6","测试舰"))throw new AssertionError("flagship identity");
        JSONObject masked=new JSONObject(choose.toString());
        masked.getJSONArray("lines").getJSONObject(0).put("box",new JSONArray(new int[]{1718,75,147,44}));
        hit(masked,"测试舰",140,559);
        hit(masked,"北方地区",1034,29);
        DailyPage northSelect=new DailyPage(masked);
        if(SeaBattle.flagship(northSelect,"2-6","测试舰")||
           !SeaBattle.maskedFlagship(northSelect,"2-6","测试舰","scout",null,null)||
           SeaBattle.maskedFlagship(northSelect,"2-6","测试舰","sailing",null,null)||
           SeaBattle.maskedFlagship(northSelect,"2-6","其他舰","scout",null,null)||
           SeaBattle.maskedFlagship(northSelect,"2-5","测试舰","scout",null,null))
            throw new AssertionError("occluded sea label needs the matching prior encounter, stage and flagship");
        JSONObject obscured=masked.getJSONArray("lines").getJSONObject(masked.getJSONArray("lines").length()-1);
        obscured.put("score",.73);
        if(SeaBattle.maskedFlagship(new DailyPage(masked),"2-6","测试舰","scout",null,null))
            throw new AssertionError("weak suffix alone");
        obscured.put("text","核心地区").put("score",.99);
        if(SeaBattle.maskedFlagship(new DailyPage(masked),"2-6","测试舰","scout",null,null))
            throw new AssertionError("different suffix");
        obscured.put("text","北方地区");
        hit(masked,"2-5|深海前哨核心地区",834,42);
        if(SeaBattle.maskedFlagship(new DailyPage(masked),"2-6","测试舰","scout",null,null))
            throw new AssertionError("conflicting map title");
        JSONObject danger=new JSONObject(choose.toString());
        hit(danger,"解除锁定",1142,811);
        if(Arena.formation(new DailyPage(danger),"梯形阵")!=-1)throw new AssertionError("real locks remain forbidden");
        hit(choose,"梯形阵",1672,692);
        if(Arena.formation(new DailyPage(choose),"梯形阵")!=-1)throw new AssertionError("duplicate formation");
        JSONObject result=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(result,"战斗结果",88,31);hit(result,"点击继续",1594,972);hit(result,"MVP",290,355);
        if(Arena.outcome(new DailyPage(result))!=1)throw new AssertionError("battle receipt");
        if(Arena.settled(1,1,0,900)||Arena.settled(1,1,1,6000)||Arena.settled(1,0,0,6000)||
           !Arena.settled(1,1,0,2800)||!Arena.settled(2,2,1,0)||Arena.settled(2,2,2,4500)||
           Arena.settled(2,1,0,5000)||Arena.settled(1,1,2,8000)||Arena.settled(0,0,0,0))
            throw new AssertionError("wait for the result animation without repeating a dismissed receipt");
        for(String ending:new String[]{"点击继续..","点击继续...","点击继续…","点击继续。"}){
            result.getJSONArray("lines").getJSONObject(1).put("text",ending);
            if(Arena.outcome(new DailyPage(result))!=1)throw new AssertionError("pulsing continuation");
        }
        result.getJSONArray("lines").getJSONObject(1).put("text","点击继续购买");
        if(Arena.outcome(new DailyPage(result))!=0)throw new AssertionError("extra text");
        result.getJSONArray("lines").getJSONObject(1).put("text","点击继续...");
        hit(result,"消耗",839,386);
        if(Arena.outcome(new DailyPage(result))!=0)throw new AssertionError("receipt blocked");
        JSONObject night=new JSONObject("{width:1920,height:1080,lines:[]}");
        hit(night,"放弃",1201,684);hit(night,"追击",653,686);hit(night,"燃料",230,788);hit(night,"弹药",238,804);
        if(!Arena.decline(new DailyPage(night)))throw new AssertionError("decline pursuit");
        hit(night,"确认",1071,501);
        if(Arena.decline(new DailyPage(night)))throw new AssertionError("no generic confirmation");
    }
    private void checkSupply(){
        Bitmap page=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            if(Vision.sortieSupply(page)!=-1)throw new AssertionError("no cards");
            Canvas canvas=new Canvas(page);
            Paint p=new Paint();
            for(int i=0;i<6;i++){
                int offset=i*223;
                p.setColor(Color.rgb(65,207,150));
                canvas.drawRect(100+offset,638,289+offset,651,p);
                p.setColor(Color.rgb(5,144,224));
                for(int y:new int[]{707,746})for(int j=0;j<5;j++){
                    int x=offset+209+17*j;
                    canvas.drawRect(x,y-9,x+14,y+8,p);
                }
            }
            if(Vision.sortieSupply(page)!=0||!Vision.practiceHealthy(page)||!Vision.practiceStocked(page))
                throw new AssertionError("healthy supply");
            p.setColor(Color.rgb(5,144,224));
            canvas.drawRect(110,140,310,202,p);
            if(Vision.activeFleet(page)!=1)throw new AssertionError("active team");
            canvas.drawRect(348,140,544,202,p);
            if(Vision.activeFleet(page)!=0)throw new AssertionError("ambiguous team");
            for(int i=0;i<6;i++){
                int x=i*223;
                p.setColor(Color.rgb(119,84,69));
                canvas.drawRect(266+x,637,289+x,652,p);
                if(Vision.practiceHealthy(page))throw new AssertionError("partial hp "+i);
                p.setColor(Color.rgb(65,207,150));canvas.drawRect(266+x,638,289+x,651,p);
                p.setColor(Color.rgb(119,84,69));canvas.drawRect(277+x,734,298+x,753,p);
                if(Vision.practiceStocked(page))throw new AssertionError("low fuel "+i);
                p.setColor(Color.rgb(5,144,224));canvas.drawRect(277+x,734,298+x,753,p);
            }
            p.setColor(Color.rgb(130,110,63));canvas.drawRect(986,632,1187,656,p);
            if(Vision.sortieSupply(page)!=11)throw new AssertionError("repairing with full supply");
            p.setColor(Color.rgb(65,207,150));canvas.drawRect(992,638,1181,651,p);
            p.setColor(Color.rgb(155,155,155));
            canvas.drawRect(1101,737,1185,754,p);
            p.setColor(Color.rgb(170,19,18));
            canvas.drawRect(1101,737,1115,754,p);
            if(Vision.sortieSupply(page)!=5)throw new AssertionError("full hp with low fuel");
            Bitmap small=Bitmap.createScaledBitmap(page,1280,720,true);
            try{
                if(Vision.sortieSupply(small)!=5)throw new AssertionError("scaled fuel");
            }finally{small.recycle();}
            p.setColor(Color.rgb(155,155,155));
            canvas.drawRect(209,698,293,715,p);
            if(Vision.sortieSupply(page)!=1)throw new AssertionError("no ammo");
        }finally{page.recycle();}
    }
    private void checkTrophies()throws Exception{
        JSONObject page=new JSONObject().put("lines",new JSONArray());
        for(String s:new String[]{"商城","活动","建造","图鉴","好友","战备券","战利品","登录奖励","升级奖励"})hit(page,s,0,0);
        if(!Vision.discardMenu(page.getJSONArray("lines")))throw new AssertionError("public menu");
        hit(page,"验证码",0,0);
        try{
            Vision.discardMenu(page.getJSONArray("lines"));
            throw new AssertionError("privacy");
        }catch(IllegalArgumentException expected){}
        Bitmap image=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            page.put("lines",new JSONArray());
            int j=0;
            for(String s:new String[]{"全部","装备","换装","舰船","其他"})hit(page,s,300+248*j++,31);
            hit(page,"类型",791,138);hit(page,"250",1608,138);hit(page,"25",1668,353);
            hit(page,"55",1668,579);
            Canvas c=new Canvas(image);
            Paint p=new Paint();
            c.drawColor(Color.rgb(46,55,65));
            p.setColor(Color.rgb(29,131,216));c.drawRect(1554,310,1610,410,p);
            for(int[] xy:new int[][]{{1636,152},{1570,369}}){
                int x=xy[0],y=xy[1];
                p.setColor(Color.rgb(15,20,40));c.drawRect(x-10,y-10,x+10,y+10,p);
                p.setColor(Color.rgb(191,35,25));c.drawRect(x-6,y+10,x+6,y+14,p);
            }
            JSONObject marks=Trophies.read(image,page.getJSONArray("lines"));
            if(marks==null||!marks.getBoolean("balance")||!marks.getJSONArray("prices").toString().equals("[369]"))
                throw new AssertionError("trophy prices");
            p.setColor(Color.YELLOW);c.drawRect(1616,135,1664,177,p);
            if(Trophies.read(image,page.getJSONArray("lines")).getBoolean("balance"))throw new AssertionError("other currency");
            p.setColor(Color.rgb(29,131,216));c.drawRect(1554,545,1610,640,p);
            for(int[] xy:new int[][]{{1434,153},{1570,595}}){
                int x=xy[0],y=xy[1];
                p.setColor(Color.rgb(186,155,128));c.drawRect(x-5,y-8,x+5,y+8,p);
                p.setColor(Color.rgb(212,153,50));c.drawRect(x-5,y+8,x+5,y+12,p);
            }
            marks=Trophies.read(image,page.getJSONArray("lines"));
            if(!marks.getJSONObject("medals").getBoolean("balance")||
                !marks.getJSONObject("medals").getJSONArray("prices").toString().equals("[595]")||
                !marks.getJSONArray("prices").toString().equals("[369]"))throw new AssertionError("mixed currencies");
            p.setColor(Color.rgb(46,55,65));c.drawRect(1616,135,1664,177,p);
            p.setColor(Color.rgb(15,20,40));c.drawRect(1626,142,1646,162,p);
            p.setColor(Color.rgb(191,35,25));c.drawRect(1630,162,1642,166,p);
            p.setColor(Color.rgb(34,134,217));c.drawRect(506,27,695,71,p);
            p.setColor(Color.WHITE);c.drawRect(1832,208,1838,281,p);
            hit(page,"剩余2次兑换",690,350);hit(page,"剩余1次兑换",690,576);hit(page,"54",1410,138);
            page.put("width",1920).put("height",1080).put("loot",Trophies.read(image,page.getJSONArray("lines")));
            Trophies.Station start=Trophies.station(image,page);
            if(start==null||!start.same(Trophies.station(image,page))||start.position!=208)throw new AssertionError("shelf marker");
            p.setColor(Color.BLACK);c.drawRect(1832,208,1838,281,p);
            p.setColor(Color.WHITE);c.drawRect(1832,221,1838,294,p);
            if(Trophies.station(image,page).follows(start))throw new AssertionError("shelf jump");
            hit(page,"确认",900,520);
            if(Trophies.station(image,page)!=null)throw new AssertionError("shelf dialog");
            if(Trophies.read(image,page.getJSONArray("lines"))!=null)throw new AssertionError("trophy prompt");
        }finally{image.recycle();}
    }
    private void checkShipCards()throws Exception{
        JSONObject page=new JSONObject("{\"width\":1920,\"height\":1080,\"lines\":[]}");
        for(String text:new String[]{"选择舰船","船坞容量","排列顺序","快速编队","显示切换","全部舰船"})
            hit(page,text,90,30);
        Bitmap screen=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Canvas c=new Canvas(screen);c.drawColor(Color.BLACK);Paint p=new Paint();
            for(int end:new int[]{563,994})for(int j=0;j<7;j++){
                int left=86+(int)Math.round(j*211.9);
                p.setColor(Color.rgb(25,108,167));c.drawRect(left,end-44,left+190,end,p);
                if(j!=1&&j!=2)continue;
                c.save();c.translate(left+156,end-114);
                p.setColor(j==1?Color.rgb(238,180,21):Color.rgb(170,171,173));
                c.drawRect(10,5,12,12,p);c.drawRect(18,5,20,12,p);c.drawRect(11,5,19,7,p);
                c.drawRect(8,12,23,15,p);c.drawRect(8,15,11,22,p);
                c.drawRect(20,15,23,22,p);c.drawRect(8,20,23,23,p);
                c.restore();
            }
            hit(page,"远征中",782,777);hit(page,"修理中",570,776);hit(page,"出征中",676,344);
            org.json.JSONArray data=ShipCards.read(screen,page.getJSONArray("lines"),sheet->{
                if(sheet.getWidth()!=1554||sheet.getHeight()!=292)throw new AssertionError("card OCR sheet");
                JSONObject hits=new JSONObject("{\"lines\":[]}");
                hit(hits,"胡德",260,92);hit(hits,"LV.101",244,50);hit(hits,"战巡(E国)",239,7);
                hit(hits,"Z31",466,237);
                return hits.getJSONArray("lines");
            });
            if(data==null||data.length()!=14||!data.getJSONObject(1).getString("lock").equals("main")||
               !data.getJSONObject(2).getString("lock").equals("copy")||!data.getJSONObject(3).getString("lock").equals("unknown")||
               !data.getJSONObject(9).getString("activity").equals("修理中")||
               !data.getJSONObject(10).getString("activity").equals("远征中")||data.getJSONObject(2).has("activity")||
               !data.getJSONObject(1).getJSONObject("name").getString("text").equals("胡德")||
               !data.getJSONObject(9).getJSONObject("name").getString("text").equals("Z31"))throw new AssertionError("ship cards");
            hit(page,"确定",689,522);
            if(ShipCards.read(screen,page.getJSONArray("lines"),sheet->{throw new AssertionError("dialog");})!=null)
                throw new AssertionError("ship selection");
        }finally{screen.recycle();}
    }
    private void checkFreeBath()throws Exception{
        JSONObject pool=new JSONObject("{\"width\":1920,\"height\":1080,\"lines\":[]}");
        hit(pool,"选择舰船",1674,52);hit(pool,"更换装饰",1782,260);
        hit(pool,"1号浴场",80,198);hit(pool,"2号浴场",80,312);
        hit(pool,"00:15:00",776,595);
        JSONObject failure=new JSONObject(pool.toString());hit(failure,"搓背失败！",784,617);
        if(!new Point(960,634).equals(Bath.recover(failure,null)))throw new AssertionError("close failed scrub only");
        hit(failure,"立即修理",710,517);
        if(Bath.recover(failure,null)!=null)throw new AssertionError("never dismiss spend");
        JSONObject textOnly=new JSONObject(pool.toString());hit(textOnly,"搓背失败！",90,617);
        if(Bath.recover(textOnly,null)!=null)throw new AssertionError("misplaced message");
        JSONObject after=new JSONObject(pool.toString());
        hit(after,"01:03:04.",323,713);
        if(Bath.earliest(after)!=15)throw new AssertionError("earliest bath timer");
        if(Bath.eligible(Arrays.asList(pool),after).size()!=1)throw new AssertionError("new occupants");
        JSONObject same=new JSONObject(pool.toString());
        hit(same,"1:03:03",323,712);
        if(!Bath.eligible(Arrays.asList(after),same).isEmpty())throw new AssertionError("punctuated timer is not new");
        hit(same,"01:05:01.2",710,712);
        if(Bath.targets(same).size()!=2)throw new AssertionError("fractional timer");
        hit(after,"确认",570,421);
        if(Bath.earliest(after)!=0)throw new AssertionError("blocked bath timer");
        if(Bath.targets(after).size()!=0)throw new AssertionError("bath popup");
        JSONObject page=new JSONObject(pool.toString());
        hit(page,"请按照箭头提示滑屏进行搓背",771,975);hit(page,"放弃",1724,982);
        Bitmap b=Bitmap.createBitmap(1920,1080,Bitmap.Config.ARGB_8888);
        try{
            Canvas c=new Canvas(b);c.drawColor(Color.rgb(32,32,32));
            Paint p=new Paint();p.setStrokeCap(Paint.Cap.ROUND);
            final String key="RUDLLR";
            for(int n=0;n<6;n++){
                c.save();c.translate(1920f*(2+n)/9,665);
                c.rotate(90*"RDLU".indexOf(key.charAt(n)));
                for(int pass=0;pass<2;pass++){
                    int v=pass==0?5:85;
                    p.setColor(Color.rgb(v,v,v));p.setStrokeWidth(pass==0?29:14);
                    c.drawLine(-44,0,44,0,p);c.drawLine(3,-42,44,0,p);c.drawLine(3,42,44,0,p);
                }
                c.restore();
            }
            if(Bath.directions(page,b)!=null)throw new AssertionError("unlit board");
            p.setColor(Color.rgb(245,147,15));c.drawRect(326,805,1422,818,p);
            if(!key.equals(Bath.directions(page,b)))throw new AssertionError("bath directions");
            JSONObject list=new JSONObject("{\"width\":1920,\"height\":1080,\"lines\":[]}");
            hit(list,"选择受损舰船",76,71);hit(list,"快速修理",724,158);
            hit(list,"全部入浴",1226,150);hit(list,"全部修理",1532,148);
            hit(list,"耗时:00:32:50",114,948);hit(list,"32/69",290,773);
            p.setColor(Color.rgb(35,121,215));c.drawRect(1206,140,1458,212,p);
            p.setColor(Color.rgb(29,101,173));c.drawRect(1760,51,1880,140,p);
            p.setColor(Color.WHITE);p.setStrokeWidth(5);c.drawLine(1819,80,1851,112,p);c.drawLine(1819,112,1851,80,p);
            if(Bath.panel(list,b)!=null)throw new AssertionError("unknown quick switch");
            p.setColor(Color.rgb(194,194,196));c.drawRect(872,165,952,198,p);
            if(!"normal".equals(Bath.panel(list,b))||Bath.dismiss(list,b)!=null)throw new AssertionError("no closing on injured ships");
            JSONObject noisySwitch=new JSONObject(list.toString());
            JSONObject sw=noisySwitch.getJSONArray("lines").getJSONObject(1);
            sw.put("text","快速修理0").put("box",new JSONArray(new int[]{723,159,235,38}));
            if(Bath.panel(noisySwitch,b)!=null||Bath.switchIndex(noisySwitch)!=1)
                throw new AssertionError("ambiguous switch needs local evidence");
            sw.put("text","167快速修理").put("box",new JSONArray(new int[]{606,155,253,44}));
            if(Bath.switchIndex(noisySwitch)!=1)throw new AssertionError("merged stock and switch");
            sw.put("text","使用快速修理");
            if(Bath.switchIndex(noisySwitch)!=-1)throw new AssertionError("never rewrite a prompt");
            sw.put("text","快速修理0").put("box",new JSONArray(new int[]{724,474,234,38}));
            if(Bath.switchIndex(noisySwitch)!=-1)throw new AssertionError("unrelated quick repair text");
            sw.put("box",new JSONArray(new int[]{723,159,235,38}));
            hit(noisySwitch,"确定",840,690);
            if(Bath.switchIndex(noisySwitch)!=-1)throw new AssertionError("unexpected confirmation");
            JSONObject twoCards=new JSONObject(list.toString());
            hit(twoCards,"49/65",574,774);
            if(Bath.panel(twoCards,b)!=null||Bath.recover(twoCards,b)==null)
                throw new AssertionError("incomplete second card can only exit at the verified cross");
            hit(twoCards,"耗时：",400,948);
            hit(twoCards,"00:22:10",484,950);
            if(!"normal".equals(Bath.panel(twoCards,b)))throw new AssertionError("two separate repair cards");
            JSONObject misplaced=new JSONObject(twoCards.toString());
            misplaced.getJSONArray("lines").getJSONObject(6).getJSONArray("box").put(0,284);
            if(Bath.panel(misplaced,b)!=null)throw new AssertionError("duplicate HP in one column");
            JSONObject changed=new JSONObject(twoCards.toString());
            changed.getJSONArray("lines").getJSONObject(6).put("text","47/65");
            if(Bath.sameCards(twoCards,changed)||!Bath.sameCards(twoCards,new JSONObject(twoCards.toString())))
                throw new AssertionError("require stable cards");
            hit(twoCards,"使用道具",900,520);
            if(Bath.recover(twoCards,b)!=null||Bath.panel(twoCards,b)!=null)
                throw new AssertionError("unexpected modal over damaged ships");
            JSONObject noFourth=new JSONObject(list.toString());
            noFourth.getJSONArray("lines").remove(3);
            if(Bath.panel(noFourth,b)!=null||Bath.dismiss(noFourth,b)!=null)
                throw new AssertionError("missing label must never allow bath");
            hit(list,"61000",163,152);hit(list,"77000",364,155);hit(list,"87",536,154);
            JSONArray strip=Bath.stock(list).getJSONArray("lines");
            if(strip.length()!=7||strip.toString().contains("耗时")||
                !"87".equals(strip.getJSONObject(6).getString("text")))throw new AssertionError("read fast inventory");
            list.getJSONArray("lines").remove(5);list.getJSONArray("lines").remove(4);
            if(Bath.dismiss(list,b)!=null)throw new AssertionError("unrecognized non-empty body");
            p.setColor(Color.rgb(237,237,237));c.drawRect(110,246,1790,967,p);
            hit(list,"检查入浴",32,488);hit(list,"停止",47,567);
            if(!"empty".equals(Bath.panel(list,b))||Bath.dismiss(list,b)==null||Bath.recover(list,b)==null)
                throw new AssertionError("empty list with assistant overlay");
            JSONObject emptyList=new JSONObject(list.toString());
            emptyList.getJSONArray("lines").remove(3);
            p.setColor(Color.rgb(35,121,215));c.drawRect(1500,140,1737,212,p);
            if(!"empty".equals(Bath.panel(emptyList,b))||Bath.dismiss(emptyList,b)==null)
                throw new AssertionError("empty list, double blue buttons, only safe to exit");
            hit(list,"确认",790,624);
            if(Bath.recover(list,b)!=null)throw new AssertionError("blocking dialog on empty list");
        }finally{b.recycle();}
    }
    private String eval(WebView web,String code)throws Exception{
        CompletableFuture<String> result=new CompletableFuture<>();
        runOnMainSync(()->{
            try{web.evaluateJavascript(code,result::complete);}
            catch(Throwable error){result.completeExceptionally(error);}
        });
        return result.get(6,TimeUnit.SECONDS);
    }
    private String stressView(WebView web)throws Exception{
        String setup="(()=>{const {S,C}=UI;const base=Object.entries(C.shipNames).filter(([k,t])=>/^(驱逐|航母|轻巡|重巡|战巡|战列|轻母|潜艇)$/.test(t));"+
            "S.port.ships=Array.from({length:1200},(_,i)=>{const [name,type]=base[i%base.length];"+
            "return {name,type,busy:false,lock:i>=base.length?'copy':'main',level:10+i%100,slots:4,equipped:[]}});"+
            "for(let i=0;i<24;i++)S.fleets[i/6|0][i%6].ship=S.port.ships[i].name;"+
            "for(const k of Object.keys(C.gear).slice(0,900))S.port.gear[k]=1;"+
            "UI.close();UI.go('home','today');return S.port.ships.length})()";
        if(!"1200".equals(eval(web,setup)))throw new AssertionError("stress setup");
        String cycle="(()=>{const {S,V}=UI;let worst=0,n=0;"+
            "for(const [id,tabs] of Object.entries({home:['today','quests','expeditions'],maps:['atlas'],ops:['events','decisive','loot','shop'],fleet:['lineup','yard','training','equipment']}))"+
            "for(const tab of tabs){const begin=performance.now();UI.go(id,tab);"+
            "if(!document.querySelector('#main > *')||V.tab!==tab)throw Error('view');"+
            "document.body.offsetHeight;worst=Math.max(worst,performance.now()-begin);n++}"+
            "if(n!==12)throw Error('tab count');UI.go('home','today');UI.dailyRound();"+
            "window.onLadyFleet([{kind:'team',team:1,ships:S.port.ships.slice(0,6).map(({name,level,type},position)=>({name,level,type,position}))}]);"+
            "if(V.fleetRead?.length!==6||!UI.backTo()||V.fleetRead)throw Error('team');UI.close();"+
            "window.onLadyScan('潜艇核心10');if(!V.readings?.length)throw Error('scan');UI.close();"+
            "if(document.querySelector('dialog[open]')||V.readings?.length||V.busy)throw Error('leak');"+
            "return [document.getElementsByTagName('*').length,Math.ceil(worst)]})()";
        int base=0,worst=0;
        for(int i=0;i<8;i++){
            JSONArray metrics=new JSONArray(eval(web,cycle));
            if(i==0)base=metrics.getInt(0);
            if(Math.abs(metrics.getInt(0)-base)>20||base<50)throw new AssertionError("growing document");
            worst=Math.max(worst,metrics.getInt(1));
        }
        if(worst>2300)throw new AssertionError("blocking render "+worst);
        return "96 tabs, 24 sheets, 1200 ships, nodes="+base+", slowestSyncMs="+worst;
    }
    private String checkView(JSONObject frame)throws Exception{
        CompletableFuture<String> result=new CompletableFuture<>();
        final WebView[] browser={null};
        runOnMainSync(()->{
            try{
                WebView web=browser[0]=new WebView(getTargetContext());
                Main.configure(web);
                web.addJavascriptInterface(new Mock(),"LadyAndroid");
                web.setWebViewClient(new WebViewClient(){
                    @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                        return Main.asset(getTargetContext(),r);
                    }
                    @Override public void onPageFinished(WebView v,String url){
                        String js="(()=>{try{if(!("+Main.READY+"))return 'incomplete page';Object.assign(UI.S,Lex.create());UI.draw();"+
                            "if(!UI.linked||!document.querySelector('[data-action=profile]'))return 'boot';"+
                            "window.onLadyScan(JSON.parse("+JSONObject.quote(frame.toString())+"));"+
                            "if(document.querySelectorAll('#sheet [data-read]:checked').length!==5)return 'read';"+
                            "document.querySelector('#sheet [data-action=saveScan]').click();"+
                            "const s=Lex.restore(localStorage.getItem('lady.lex.v1'));"+
                            "return s.port.cores.join(',')+' '+DayPlan.suggest(s).core;}catch(e){return String(e).slice(0,130)}})()";
                        v.evaluateJavascript(js,result::complete);
                    }
                });
                web.loadUrl(Main.HOME);
            }catch(Throwable t){result.completeExceptionally(t);}
        });
        try{
            String value=result.get(13,TimeUnit.SECONDS);
            if(!"\"170,23,30,40,8 潜艇\"".equals(value))throw new AssertionError("Native WebView pipeline "+value);
            return stressView(browser[0]);
        }finally{runOnMainSync(()->{if(browser[0]!=null)browser[0].destroy();});}
    }
    @Override public void onCreate(Bundle args){start();}
    @Override public void onStart(){
        Bundle answer=new Bundle();
        try{
            final Bitmap image=Bitmap.createBitmap(1280,720,Bitmap.Config.ARGB_8888);
            Canvas c=new Canvas(image);c.drawColor(Color.rgb(17,40,72));
            Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.WHITE);p.setTextSize(31);
            String[] lines={"历史战役","驱逐改造核心 170","巡洋改造核心 23","战列改造核心 30","航母改造核心 40","潜艇改造核心 8"};
            for(int i=0;i<lines.length;i++)c.drawText(lines[i],88,76+i*82,p);
            final int[] inputs={0},stage={0};
            Vision.Device stub=new Vision.Device(){
                public boolean live(){return true;}
                public void stage(String name){stage[0]++;}
                public Bitmap frame(){return image.copy(Bitmap.Config.ARGB_8888,false);}
                public boolean move(int x,int y,int a,int b,int t){inputs[0]++;return true;}
            };
            try(Vision v=new Vision(getTargetContext(),stub)){
                JSONObject output=v.scan(image);
                answer.putString("ocr",output.getJSONArray("lines").toString());
                if(output.getJSONArray("lines").length()<5||!output.toString().contains("潜艇"))throw new AssertionError("missing Chinese OCR");
                answer.putString("uiStress",checkView(output));
                checkEntry();
                checkNumbers(v);
                checkGuard();
                checkDaily();
                checkTour();
                checkTrophies();
                checkShipCards();
                checkSupply();
                checkFreeBath();
                CollectionsStep collect=new CollectionsStep(getTargetContext());
                JSONObject grid=new JSONObject("{\"width\":1280,\"height\":720,\"lines\":[]}");
                String[] labels={"每日签到","第一天","第二天","第三天","第四天","第五天","第六天","第七天","领取奖励"};
                for(int i=0;i<labels.length;i++){
                    int[] box=i==0?new int[]{130,192,123,31}:i==8?new int[]{588,466,96,28}:
                        new int[]{i<7?195+(i-1)*120:967,273,56,26};
                    grid.getJSONArray("lines").put(new JSONObject().put("text",labels[i]).put("score",.98)
                        .put("box",new org.json.JSONArray(box)));
                }
                if(!collect.decide("sign","start",grid).op.equals("take")||!collect.decide("sign","take",grid).op.equals("stop"))
                    throw new AssertionError("weekly sign");
                grid.getJSONArray("lines").put(grid.getJSONArray("lines").getJSONObject(8));
                if(!collect.decide("sign","start",grid).op.equals("stop"))throw new AssertionError("two buttons");
                JSONObject mail=new JSONObject("{\"width\":1280,\"height\":720,\"lines\":[]}");
                for(String text:new String[]{"收件箱","未领取","全部领取"}){
                    mail.getJSONArray("lines").put(new JSONObject().put("text",text).put("score",.98)
                        .put("box",new org.json.JSONArray("[70,252,135,28]")));
                }
                if(!collect.decide("mail","enter",mail).op.equals("take")||!collect.decide("mail","take",mail).op.equals("stop"))
                    throw new AssertionError("claim state");
                mail.getJSONArray("lines").put(new JSONObject().put("text","付费确认").put("score",.8));
                if(!collect.decide("mail","enter",mail).op.equals("stop"))throw new AssertionError("paid");
                JSONObject only=new JSONObject("{\"items\":[],\"collect\":[\"mail\"],\"exitGame\":false}");
                if(Jobs.compile(getTargetContext(),only).size()!=0)throw new AssertionError("unexpected task");
                only.put("sessionMinutes",120);
                if(Jobs.sessionMinutes(only)!=120||!Jobs.compile(getTargetContext(),only).isEmpty())throw new AssertionError("session");
                boolean badDuration=false;
                try{Jobs.compile(getTargetContext(),only.put("sessionMinutes",600));}catch(IllegalArgumentException expected){badDuration=true;}
                if(!badDuration)throw new AssertionError("overlong session");
                JSONObject buildPlan=new JSONObject("{\"items\":[{\"kind\":\"build\",\"recipe\":\"large\",\"count\":1}],\"exitGame\":false,\"sessionMinutes\":240}");
                Jobs.Job build=Jobs.compile(getTargetContext(),buildPlan).get(0);
                if(build.allowsBuild(1)||!build.allowsBuild(2))throw new AssertionError("default reserve");
                buildPlan.put("buildReserve",7);
                build=Jobs.compile(getTargetContext(),buildPlan).get(0);
                if(build.buildCount!=1||build.allowsBuild(7)||!build.allowsBuild(8))throw new AssertionError("custom reserve");
                for(Object bad:new Object[]{0,1.5,-1,10000000,"2",false}){
                    boolean blocked=false;
                    try{Jobs.compile(getTargetContext(),buildPlan.put("buildReserve",bad));}
                    catch(IllegalArgumentException ok){blocked=true;}
                    if(!blocked)throw new AssertionError("invalid reserve");
                }
                if(v.port()||inputs[0]!=0)throw new AssertionError("unsafe preflight");
                p.setTextSize(32);
                c.drawText("出征",1201,694,p);
                if(!v.port()||inputs[0]!=0)throw new AssertionError("missing port");
                JSONObject plan=new JSONObject("{\"items\":[{\"kind\":\"map\",\"code\":\"3-4\",\"count\":2,\"nodes\":1,\"detour\":false,\"fleet\":1,\"formation\":\"单纵阵\"}],\"exitGame\":false}");
                Jobs.Job j=Jobs.compile(getTargetContext(),plan).get(0);
                if(j.pipe.getJSONObject("战斗次数").getInt("max_hit")!=2)throw new AssertionError("plan");
                plan.getJSONArray("items").getJSONObject(0).put("nodes",2);
                plan.put("rotation",new JSONObject("{\"fleets\":[1,3],\"startAt\":0,\"until\":1798260000000}"));
                java.util.List<Jobs.Job> rotation=Jobs.compile(getTargetContext(),plan);
                if(rotation.size()!=2||rotation.get(1).pipe.getJSONObject("战斗次数").getInt("max_hit")!=1||
                    rotation.get(0).pipe.toString().equals(rotation.get(1).pipe.toString()))throw new AssertionError("rotation");
                plan.getJSONObject("rotation").put("fleets",new org.json.JSONArray("[1,1]"));
                boolean invalid=false;
                try{Jobs.compile(getTargetContext(),plan);}catch(IllegalArgumentException expected){invalid=true;}
                if(!invalid)throw new AssertionError("duplicate team");
                String unit="{\"%s\":{\"recognition\":\"DirectHit\",\"action\":\"Click\",\"target\":[210,290,1,1],\"next\":[],\"post_delay\":0}}";
                v.execute(new Jobs.Job("claim","自检点击",new JSONObject(String.format(unit,"自检点击"))));
                if(inputs[0]!=1||stage[0]!=1)throw new AssertionError("callback "+inputs[0]+" "+stage[0]);
                boolean denied=false;
                try{v.execute(new Jobs.Job("decisive","决战修理舰船",new JSONObject(String.format(unit,"决战修理舰船"))));}
                catch(IllegalStateException expected){denied=true;}
                if(!denied||inputs[0]!=1)throw new AssertionError("unbudgeted repair");
                answer.putString("checks","Timeout, cancel, 500 double-starts, daily tour, bath timers, free gestures, quick switch, WebView OCR, save, lowest core, HP vs fuel and ammo, preflight, 3-4, rotation, synthetic input only, repair budget, PNG decode");
            }
            try(Vision v=new Vision(getTargetContext(),null)){
                java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
                image.compress(Bitmap.CompressFormat.PNG,100,bytes);
                Bitmap decoded=Pictures.decode(new java.io.ByteArrayInputStream(bytes.toByteArray()));
                if(v.scan(decoded).getJSONArray("lines").length()<5)throw new AssertionError("offline mode");
                decoded.recycle();
                boolean rejected=false;
                try{Pictures.decode(new java.io.ByteArrayInputStream(new byte[100]));}catch(java.io.IOException ok){rejected=true;}
                if(!rejected)throw new AssertionError("accepted an invalid image");
            }
            try(Vision v=new Vision(getTargetContext(),stub,1)){
                if(!v.port())throw new AssertionError("port");
                String key="决战大破修理BOSS4";
                Jobs.Job j=new Jobs.Job("decisive",key,new JSONObject("{\""+key+"\":{\"recognition\":\"DirectHit\",\"action\":\"Click\",\"target\":[210,290,1,1],\"next\":[],\"post_delay\":0}}"));
                v.execute(j);
                boolean denied=false;
                try{v.execute(j);}catch(IllegalStateException ok){denied=true;}
                if(!denied||inputs[0]!=2)throw new AssertionError("cap");
            }
            try(Vision v=new Vision(getTargetContext(),stub)){
                String key="战斗开始出征";
                Jobs.Job j=new Jobs.Job("map",key,new JSONObject("{\""+key+"\":{\"recognition\":\"ColorMatch\",\"roi\":[30,30,20,20],\"lower\":[0,0,0],\"upper\":[3,3,3],\"timeout\":2000,\"action\":\"Click\",\"target\":[210,290,1,1],\"next\":[],\"on_error\":[],\"post_delay\":0}}"));
                c.drawColor(Color.BLACK);
                p.setColor(Color.rgb(65,207,150));
                c.drawRect(66,425,193,435,p);
                p.setColor(Color.rgb(5,144,224));
                c.drawRect(137,462,197,505,p);
                v.execute(j);
                if(inputs[0]!=3)throw new AssertionError("good supply");
                p.setColor(Color.GRAY);c.drawRect(137,490,197,505,p);
                String failure="";
                try{v.execute(j);}catch(IllegalStateException e){failure=e.getMessage();}
                if(!failure.contains("第 1 位油弹")||inputs[0]!=3)
                    throw new AssertionError("supply gate: "+failure+" input count "+inputs[0]);
            }
            try(Vision v=new Vision(getTargetContext(),stub)){
                String key="点击建造按钮";
                JSONObject event=new JSONObject().put("recognition","DirectHit").put("action","Click")
                    .put("target",new JSONArray("[210,290,1,1]")).put("next",new JSONArray()).put("post_delay",0);
                JSONObject unit=new JSONObject().put(key,event);
                v.execute(new Jobs.Job("build",key,unit,1,1));
                if(inputs[0]!=4)throw new AssertionError("one synthetic construction");
                boolean stopped=false;
                try{v.execute(new Jobs.Job("claim",key,unit));}catch(IllegalStateException e){stopped=e.getMessage().contains("建造");}
                if(!stopped||inputs[0]!=4)throw new AssertionError("unrequested construction");
                answer.putString("blueprints","live slot, reserves, bounded synthetic taps");
            }
            image.recycle();finish(Activity.RESULT_OK,answer);
        }catch(Throwable e){
            answer.putString("diagnostic",android.util.Log.getStackTraceString(e).substring(0,Math.min(950,android.util.Log.getStackTraceString(e).length())));
            finish(Activity.RESULT_CANCELED,answer);
        }
    }
}
