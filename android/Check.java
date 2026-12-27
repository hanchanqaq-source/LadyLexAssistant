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
        hit(p,"消耗资源",52,988);
        if(i.action("backFromBattle",p)!=null)throw new AssertionError("battle blocked");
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
            if(Vision.sortieSupply(page)!=0)throw new AssertionError("healthy supply");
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
        JSONObject after=new JSONObject(pool.toString());
        hit(after,"01:03:04.",323,713);
        if(Bath.eligible(Arrays.asList(pool),after).size()!=1)throw new AssertionError("new occupants");
        JSONObject same=new JSONObject(pool.toString());
        hit(same,"1:03:03",323,712);
        if(!Bath.eligible(Arrays.asList(after),same).isEmpty())throw new AssertionError("punctuated timer is not new");
        hit(same,"01:05:01.2",710,712);
        if(Bath.targets(same).size()!=2)throw new AssertionError("fractional timer");
        hit(after,"确认",570,421);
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
            hit(list,"61000",163,152);hit(list,"77000",364,155);hit(list,"87",536,154);
            JSONArray strip=Bath.stock(list).getJSONArray("lines");
            if(strip.length()!=7||strip.toString().contains("耗时")||
                !"87".equals(strip.getJSONObject(6).getString("text")))throw new AssertionError("read fast inventory");
            list.getJSONArray("lines").remove(5);list.getJSONArray("lines").remove(4);
            if(!"empty".equals(Bath.panel(list,b))||Bath.dismiss(list,b)==null)throw new AssertionError("empty close");
        }finally{b.recycle();}
    }
    private void checkView(JSONObject frame)throws Exception{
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
                        String js="(()=>{try{Object.assign(UI.S,Lex.create());UI.draw();"+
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
                checkView(output);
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
                answer.putString("checks","Daily tour, bath timers, free gestures, quick switch, WebView OCR, save, lowest core, HP vs fuel and ammo, preflight, 3-4, rotation, synthetic input only, repair budget, PNG decode");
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
