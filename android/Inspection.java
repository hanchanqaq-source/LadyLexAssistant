package io.ladylex.assistant;

import android.content.Context;
import android.graphics.Bitmap;
import android.os.SystemClock;
import java.util.*;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Only the fixed inspection route can use these gestures. The WebView cannot supply coordinates. */
final class Inspection {
    private final JSONObject rules;
    private final Pattern stop,stock,ratio,right,battleFooter;
    Inspection(Context context)throws Exception{
        rules=new JSONObject(Vision.read(context.getAssets().open("inspection.json")));
        stop=Pattern.compile(rules.getString("stop"));
        stock=Pattern.compile(rules.getString("stock"));
        ratio=Pattern.compile(rules.getString("ratio"));
        right=Pattern.compile(rules.getString("right"));
        battleFooter=Pattern.compile(rules.getString("battleFooter"));
    }
    static class Line {
        final String text;
        final JSONObject raw;
        final double x,y,score;
        Line(JSONObject line,int w,int h)throws Exception{
            raw=line;text=raw.getString("text");score=raw.getDouble("score");
            JSONArray box=line.getJSONArray("box");
            int a=box.getInt(0),b=box.getInt(1),c=box.getInt(2),d=box.getInt(3);
            if(a<0||b<0||c<1||d<1||a+c>w||b+d>h||!(score>=0&&score<=1)||text.length()>86)
                throw new IllegalArgumentException("页面读数异常");
            x=a*1920.0/w;y=b*1080.0/h;
        }
    }
    private static String yardType(String kind){
        return kind.equals("shipStock")?"建造":kind.equals("gearStock")?"开发":null;
    }
    // The finished-batch bubble can be merged with the first or third tab.
    // Only canonicalize inside the tab strip, never on an action button.
    private static Line yardTab(Line r,int w,int h)throws Exception{
        if(r.y>36||r.score<.92)return r;
        int x="建造完成".equals(r.text)?300:"开发完成".equals(r.text)?796:-1;
        if(x<0||Math.abs(r.x-x)>36)return r;
        return new Line(new JSONObject(r.raw.toString()).put("text",r.text.substring(0,2)),w,h);
    }
    private static int rowIndex(double y,int first){
        for(int i=0;i<4;i++)if(Math.abs(y-first-211*i)<42)return i;
        return -1;
    }
    private static int iconColumn(Line r){
        if(r.y<108||r.y>155||!r.text.matches("[0-9]{1,6}"))return -1;
        for(int i=0;i<3;i++){
            double offset=r.x-1258-210*i;
            if(offset>=-16&&offset<=37)return i;
        }
        return -1;
    }
    private static boolean stockIcon(Bitmap b,int s){
        int colored=0;
        for(int x=1272+210*s;x<=1305+210*s;x+=3)for(int y=121;y<=156;y+=3){
            int rgb=b.getPixel(x*b.getWidth()/1920,y*b.getHeight()/1080);
            int red=(rgb>>16)&255,green=(rgb>>8)&255,blue=rgb&255;
            if(s==1?red>145&&red>green+50&&red>blue+55:blue>158&&blue>red+45&&green>red+28)colored++;
        }
        return colored>=14;
    }
    private static int slot(Line r){
        if(!(r.x>1185&&r.x<1820&&r.y>99&&r.y<186&&r.text.matches("[0-9]{1,6}")))return -1;
        if(iconColumn(r)>=0)return -2;
        for(int i=0;i<3;i++)if(Math.abs(r.x-1319-210*i)<60)return i;
        return -2;
    }
    private List<Line> rows(JSONObject p,String kind)throws Exception{
        int w=p.getInt("width"),h=p.getInt("height");
        JSONArray data=p.getJSONArray("lines");
        if(h<640||h>4320||Math.abs((double)w/h-16.0/9)>.018||data.length()<3||data.length()>180)
            throw new IllegalArgumentException("请用 16∶9 横屏打开母港，关闭遮挡后重试");
        List<Line> out=new ArrayList<>();
        for(int i=0;i<data.length();i++){
            Line r=new Line(data.getJSONObject(i),w,h);
            if(yardType(kind)!=null)r=yardTab(r,w,h);
            if(stop.matcher(r.text).find()){
                if(kind.equals("battle")&&r.x>15&&r.x<105&&r.y>956&&r.y<1032&&r.score>=.86&&
                    battleFooter.matcher(r.text).matches())continue;
                if(yardType(kind)!=null&&r.text.equals("点击开始"+yardType(kind))&&r.score>=.86&&
                    r.x>1380&&r.x<1550&&rowIndex(r.y,232)>=0)continue;

                throw new IllegalArgumentException("画面变化或出现弹窗，已停止检查");
            }
            out.add(r);
        }
        return out;
    }
    private boolean group(List<Line> rows,String key)throws Exception{
        JSONArray group=rules.getJSONObject("groups").getJSONArray(key);
        for(int i=0;i<group.length();i++){
            JSONArray a=group.getJSONArray(i);
            String text=a.getString(0);
            int count=0;
            for(Line r:rows){
                if(Math.abs(r.x-a.getInt(1))>=73||Math.abs(r.y-a.getInt(2))>=47)continue;
                if("#".equals(text)?stock.matcher(r.text).matches():text.equals(r.text)){
                    if(r.score<.86||++count>1)return false;
                }
            }
            if(count!=1)return false;
        }
        return true;
    }
    private boolean balance(Line r){
        return r.x>1130&&r.x<1430&&r.y>62&&r.y<339&&ratio.matcher(r.text).matches();
    }
    private boolean match(List<Line> rows,String kind)throws Exception{
        if(kind.equals("menu")||kind.equals("submenu")||kind.equals("openSidebar")){
            if(!group(rows,"home")||!group(rows,"top")||!group(rows,"menu"))return false;
            boolean extra=false;
            for(Line r:rows){
                if(r.text.matches("资源产量|任务目标|开始建造|开始开发"))return false;
                if(r.text.equals("特别船坞")||r.text.equals("建造")&&r.x>475)extra=true;
            }
            return extra?!kind.equals("menu")&&group(rows,"submenu"):!kind.equals("submenu");
        }
        if(yardType(kind)!=null){
            if(!group(rows,"yard"))return false;
            Set<Integer> counts=new HashSet<>(),buttons=new HashSet<>();
            for(Line r:rows){
                int s=slot(r);
                if(s!= -1&&(s<0||r.score<.86||!counts.add(s)))return false;
                if(r.text.startsWith("开始建造")||r.text.startsWith("开始开发")){
                    int i=rowIndex(r.y,318);
                    if(!r.text.equals("开始"+yardType(kind))||r.x<=1422||r.x>=1608||
                        r.score<.86||i<0||!buttons.add(i))return false;
                }
            }
            return counts.size()==3&&!buttons.isEmpty();
        }
        if(kind.equals("home")||kind.equals("stock")){
            if(!group(rows,"home")||!group(rows,"top"))return false;
            boolean title=false,menu=false;
            int nums=0;
            for(Line r:rows){
                if(r.text.equals("资源产量")&&r.x>845&&r.x<1065&&r.y>65&&r.y<136&&r.score>=.84)title=true;
                if(r.text.contains("资源产量")||r.text.matches("商城|图鉴|改造|任务目标|好友"))menu=true;
                if(balance(r))nums++;
            }
            return kind.equals("stock")?title&&nums==4:!menu&&nums==0;
        }
        if(kind.equals("tasks")||kind.equals("cards")){
            if(!group(rows,"tasks"))return false;
            List<Double> ys=new ArrayList<>();
            int marks=0;
            boolean empty=false;
            for(Line r:rows){
                if(r.text.startsWith("任务目标")&&r.x>420&&r.x<645&&r.y>109&&r.y<929&&r.score>=.73)ys.add(r.y);
                if((r.text.startsWith("任务完成度")||r.text.equals("领取奖励"))&&
                    r.x>1390&&r.x<1750&&r.y>96&&r.y<924&&r.score>=.70)marks++;
                if(r.text.matches("暂无任务|暂无此类任务|没有任务|没有可接任务"))empty=true;
            }
            if(kind.equals("tasks"))return !ys.isEmpty()&&marks>0||empty;
            if(ys.size()!=3||marks!=3)return false;
            Collections.sort(ys);
            boolean aligned=true;
            for(int i=0;i<3;i++)if(Math.abs(ys.get(i)-230-270*i)>=62)aligned=false;
            if(aligned)return true;
            // The first heading can be above the viewport while the next
            // heading is visible at the bottom. This allows only a swipe.
            if(ys.get(0)<132||ys.get(0)>168)return false;
            int progress=0,buttons=0;
            for(int i=0;i<3;i++)if(Math.abs(ys.get(i)-ys.get(0)-270*i)>14)return false;
            for(Line r:rows){
                if(r.text.contains("领取"))return false;
                if(r.score<.84)continue;
                for(int i=0;i<3;i++){
                    if(r.text.startsWith("任务完成度")&&r.x>1420&&r.x<1590&&Math.abs(r.y-ys.get(i)-203)<17)
                        progress|=1<<i;
                    if(r.text.equals("前往")&&r.x>1570&&r.x<1710&&Math.abs(r.y-ys.get(i)-73)<17)
                        buttons|=1<<i;
                }
            }
            return progress==7&&buttons==7;
        }
        if(kind.equals("sea")||kind.equals("battle")){
            if(!group(rows,"sea"))return false;
            int cores=0,count=0;boolean reset=false;
            for(Line r:rows){
                if(r.text.endsWith("改造核心")&&r.x<1810&&r.y>728&&r.y<887)cores++;
                if(r.text.equals("重置")&&r.x>1600&&r.y<215)reset=true;
                if(r.text.matches("[0-8]/8")&&r.y>840)count++;
            }
            return kind.equals("sea")?cores==0&&!reset:cores>=4&&reset&&count>=4;
        }
        return false;
    }
    int[] action(String name,JSONObject p)throws Exception{
        if(name.equals("leaveSupply"))return Provision.shown(new DailyPage(p))?new int[]{
            Math.round(319*p.getInt("width")/1920f),Math.round(844*p.getInt("height")/1080f)}:null;
        if(name.equals("returnChart"))return Chart.parse(new DailyPage(p))!=null?new int[]{
            Math.round(61*p.getInt("width")/1920f),Math.round(56*p.getInt("height")/1080f)}:null;
        if(name.equals("returnPrep"))return Arena.prepPage(new DailyPage(p))?new int[]{
            Math.round(61*p.getInt("width")/1920f),Math.round(56*p.getInt("height")/1080f)}:null;
        if(name.equals("returnArena"))return Daily.opponents(new DailyPage(p))?new int[]{
            Math.round(61*p.getInt("width")/1920f),Math.round(56*p.getInt("height")/1080f)}:null;
        if(name.equals("returnVoyage"))return Voyages.list(new DailyPage(p))?new int[]{
            Math.round(61*p.getInt("width")/1920f),Math.round(56*p.getInt("height")/1080f)}:null;
        if(name.equals("cancelFleetFilter")){
            int[] button=FleetFilter.cancel(new DailyPage(p));
            return button==null?null:new int[]{Math.round(button[0]*p.getInt("width")/1920f),
                Math.round(button[1]*p.getInt("height")/1080f)};
        }
        if(name.equals("returnFleetGrid"))return Regroup.exitGrid(new DailyPage(p))?new int[]{
            Math.round(61*p.getInt("width")/1920f),Math.round(56*p.getInt("height")/1080f)}:null;
        if(name.equals("returnShipCard"))return Outfit.matches(p,null)?new int[]{
            Math.round(67*p.getInt("width")/1920f),Math.round(68*p.getInt("height")/1080f)}:null;
        if(name.equals("returnDock"))return FleetRead.header(p)?new int[]{
            Math.round(61*p.getInt("width")/1920f),Math.round(56*p.getInt("height")/1080f)}:null;
        if(name.equals("returnFormula"))return Factory.page(p)?new int[]{
            Math.round(62*p.getInt("width")/1920f),Math.round(56*p.getInt("height")/1080f)}:null;
        JSONArray spec=rules.getJSONObject("steps").optJSONArray(name);
        if(spec==null)return null;
        try{String kind=spec.getString(0);if(!match(rows(p,kind),kind))return null;}
        catch(IllegalArgumentException ex){return null;}
        int[] command=new int[spec.length()-1];
        for(int i=0;i<command.length;i++){
            double scale=i==4?1.0:(i%2==0?p.getInt("width")/1920.0:p.getInt("height")/1080.0);
            command[i]=(int)Math.round(spec.getInt(i+1)*scale);
        }
        return command;
    }
    JSONObject cleaned(String kind,JSONObject p)throws Exception{
        List<Line> list=rows(p,kind);
        if(!match(list,kind.equals("quests")?"tasks":kind))throw new IllegalStateException("未确认目标页面，已停止检查");
        JSONArray lines=new JSONArray();
        for(Line r:list){
            String t=r.text;
            double x=r.x,y=r.y;
            boolean keep=false;
            if(kind.equals("stock"))keep=t.equals("资源产量")||balance(r);
            if(yardType(kind)!=null)keep=y<70&&t.matches("建造|解装|开发|废弃")||slot(r)>=0||t.equals("开始"+yardType(kind));
            if(kind.equals("quests"))keep=y>96&&y<934&&(
                x>420&&x<645&&!t.matches("[0-9]+")&&!t.equals("奖励")||
                x>735&&x<840&&t.equals("一次胜利")||
                x>1390&&x<1822&&(right.matcher(t).matches()||t.equals("领取奖励"))||
                x>120&&x<295&&t.equals("奖励")||x>303&&x<1325&&t.matches(".*[0-9].*"));
            if(kind.equals("battle"))keep=y<210&&(t.matches("出征|演习|远征|战役|决战|重置")||
                t.contains("难度")||y>88&&t.matches("[0-9]+"))||t.contains("改造核心")||t.matches("[0-8]/8");
            if(keep)lines.put(r.raw);
        }
        return new JSONObject().put("width",p.getInt("width")).put("height",p.getInt("height")).put("lines",lines);
    }
    private int w,h;
    private Vision vision;
    private Vision.Device device;
    private JSONObject current;
    // Only the initial, passive harbour may use this reconnect. A retry
    // elsewhere could replay a previous action. Require the unobstructed
    // specific message, one blue button and the dimmed harbour behind it.
    static boolean brokenPort(JSONObject p,Bitmap b)throws Exception{
        int w=p.getInt("width"),h=p.getInt("height");
        JSONArray data=p.getJSONArray("lines");
        if(b==null||w!=b.getWidth()||h!=b.getHeight()||h<640||h>4320||
           Math.abs((double)w/h-16.0/9)>.018||data.length()<8||data.length()>22)return false;
        String[] labels={"请检查您的网络连接","重试","任务","船坞","出征"};
        int[] xs={794,918,1328,1548,1816},ys={426,587,998,1002,1000};
        int found=0,bars=0;
        for(int i=0;i<data.length();i++){
            Line r=new Line(data.getJSONObject(i),w,h);
            int id=Arrays.asList(labels).indexOf(r.text);
            if(id>=0){
                if((found&(1<<id))!=0||r.score<.91||Math.abs(r.x-xs[id])>29||Math.abs(r.y-ys[id])>21)return false;
                found|=1<<id;
                continue;
            }
            if(r.text.matches(".*(登录|账号|切换|密码|验证|维护|协议|公告|聊天|确认|确定|取消|购买|支付|使用|加速|快速|充值|钻石|领取|获得|重试|网络|连接|提交|消耗|建造|战斗|是否|出击|邮件|远征|退出).*"))return false;
            if(r.y>255&&r.y<675&&r.x>480&&r.x<1410)return false;
            if(r.y<64&&r.score>=.86&&r.text.matches("[0-9]{1,7}"))
                for(int n=0;n<4;n++)if(Math.abs(r.x-954-201*n)<76)bars|=1<<n;
        }
        if(found!=31||Integer.bitCount(bars)<3)return false;
        for(int x:new int[]{708,879,1041,1212})for(int y:new int[]{324,378,522,592,630,667}){
            int c=b.getPixel(x*w/1920,y*h/1080),red=(c>>16)&255,green=(c>>8)&255,blue=c&255;
            if(y==324||(x==879||x==1041)&&(y==592||y==630)){
                if(blue<162||green<76||blue-green<49||green-red<63)return false;
            }else if(red<195||red>247||Math.abs(green-red)>13||Math.abs(blue-red)>13)return false;
        }
        return true;
    }
    // Reconnect only from an interrupted task LIST. Never retry a transaction
    // or send a second request from a battle, construction or reward dialog.
    static boolean brokenList(JSONObject page)throws Exception{
        int w=page.getInt("width"),h=page.getInt("height");
        JSONArray data=page.getJSONArray("lines");
        if(h<640||Math.abs((double)w/h-16.0/9)>.018||data.length()>90)return false;
        Set<String> found=new HashSet<>();
        String[] labels={"主线","日常","周常","限时","请检查您的网络连接","重试"};
        int[] xs={548,795,1044,1290,796,918},ys={26,26,26,26,430,587};
        boolean objective=false;
        for(int i=0;i<data.length();i++){
            Line row=new Line(data.getJSONObject(i),w,h);
            if(row.text.matches(".*(账号|登录|支付|确认|确定|取消|购买|快速|加速|消耗|钻石|领取奖励|提交|验证码|密码|退出|重置|协议|充值|是否|使用道具|断开连接).*"))return false;
            if(row.text.startsWith("任务目标")&&row.x>425&&row.x<650&&row.y>110&&row.y<930&&row.score>=.86)objective=true;
            int n=Arrays.asList(labels).indexOf(row.text);
            if(n<0)continue;
            if(n<=3&&row.y>106)continue;
            if(row.score<.89||Math.abs(row.x-xs[n])>49||Math.abs(row.y-ys[n])>32||!found.add(labels[n]))return false;
        }
        return objective&&found.size()==labels.length;
    }
    private String navigation(JSONObject page)throws Exception{
        for(String step:new String[]{"backFromQuest","backFromBattle","closeResources","closeMenu","backFromYard","returnFormula","returnDock","returnShipCard","cancelFleetFilter","returnFleetGrid","returnVoyage","returnArena","returnPrep","returnChart","leaveSupply"})
            if(action(step,page)!=null)return step;
        return null;
    }
    // An explicit request may enter the existing character on the selected
    // server. No authentication, server switching, acknowledgements or retries.
    void awaitHome(Vision v,Vision.Device d)throws Exception{awaitHome(v,d,null,false,false);}
    void awaitHome(Vision v,Vision.Device d,Voyages trips,boolean taskClaim,boolean allowPortRetry)throws Exception{
        String lastReceipt=null;
        boolean acknowledged=false;
        long until=SystemClock.elapsedRealtime()+65000;
        int titles=0,blanks=0,frames=0,maxLines=0;
        boolean entered=false,recovered=false;
        int broken=0,returns=0,unreadFactory=0,portFrames=0;
        android.graphics.Point priorBath=null;
        String previous=null;
        d.stage("等待母港");
        while(d.live()&&SystemClock.elapsedRealtime()<until){
            Bitmap b=d.frame();
            JSONObject p;
            android.graphics.Point bath;
            String receipt;
            boolean disconnected;
            try{
                p=v.startup(b);Chart.refine(v,b,p);FleetFilter.refine(v,b,p);refineYard(v,p,b);Bath.refine(v,p,b);bath=Bath.recover(p,b);
                disconnected=allowPortRetry&&!entered&&!acknowledged&&returns==0&&brokenPort(p,b);
                if(bath==null)bath=Arena.closeButton(new DailyPage(p),b);
                receipt=taskClaim?new DailyPage(p).taskReward(v,b):null;
                if((frames==1||frames==5)&&bath==null)Bath.diagnostics(p,b);
            }finally{b.recycle();}
            if(!d.live())break;
            if(disconnected){
                if(recovered)throw new IllegalStateException("母港仍然断线，未重复重试");
                if(++portFrames>=2){
                    int x=Math.round(963*p.getInt("width")/1920f),y=Math.round(610*p.getInt("height")/1080f);
                    recovered=true;
                    d.stage("恢复母港连接");
                    if(!d.live()||!d.move(x,y,x,y,0))throw new IllegalStateException("母港重连已中断");
                    SystemClock.sleep(3300);
                }
                broken=0;lastReceipt=null;priorBath=null;previous=null;titles=0;
                SystemClock.sleep(540);continue;
            }
            portFrames=0;
            if(action("resources",p)!=null)return;
            if(receipt!=null){
                if(acknowledged)throw new IllegalStateException("任务回执仍在，未重复确认");
                previous=null;priorBath=null;titles=0;
                if(receipt.equals(lastReceipt)){
                    int x=Math.round(959*p.getInt("width")/1920f),y=Math.round(621*p.getInt("height")/1080f);
                    d.stage("核对上次领奖");
                    if(!d.move(x,y,x,y,0))throw new IllegalStateException("任务回执已中断");
                    acknowledged=true;SystemClock.sleep(1610);
                }else SystemClock.sleep(450);
                lastReceipt=receipt;continue;
            }
            lastReceipt=null;
            if(trips!=null&&trips.resumeAtStart(p,v,this,d)){allowPortRetry=false;previous=null;titles=0;continue;}
            if(brokenList(p)){
                if(recovered)throw new IllegalStateException("任务页仍然断线，未重复提交");
                if(++broken>=2){
                    int x=Math.round(963*p.getInt("width")/1920f),y=Math.round(610*p.getInt("height")/1080f);
                    d.stage("恢复任务页");
                    if(!d.move(x,y,x,y,0))throw new IllegalStateException("已离开任务页");
                    recovered=true;SystemClock.sleep(3300);
                }
                previous=null;titles=0;SystemClock.sleep(540);continue;
            }
            broken=0;
            String next=navigation(p);
            if(next==null&&bath!=null&&bath.equals(priorBath)){
                if(++returns>4)throw new IllegalStateException("未能从当前页面返回母港");
                d.stage("返回母港");
                int x=Math.round(bath.x*p.getInt("width")/1920f),y=Math.round(bath.y*p.getInt("height")/1080f);
                if(!d.move(x,y,x,y,0))throw new IllegalStateException("检查已中断");
                priorBath=null;previous=null;titles=0;SystemClock.sleep(1700);continue;
            }
            priorBath=next==null?bath:null;
            if(next==null&&(frames==1||frames==5)){
                Outfit.diagnostics(p);
                yardDiagnostics(p);
                DailyPage view=new DailyPage(p);
                if(view.count("出征")==1)Chart.diagnose(view);
                if(view.has("选择舰船|快速编队|排列顺序")){
                    if(view.has("确定|取消|大型|护卫"))FleetFilter.diagnostics(view);
                    android.util.Log.i("LadyLexStatus","formation return header="+view.has("^选择舰船")+
                        " menu="+view.at("排列顺序",1678,526)+"/"+view.at("快速编队",1670,311)+"/"+view.at("类型",1712,669)+
                        " detail="+view.has("^详情关$")+" all="+view.has("^全部舰船$")+" display="+view.has("^显示切换$")+
                        " cap="+view.count("船坞容量")+" plain="+view.plain()+" order="+Regroup.descending(view)+
                        " dialog="+view.has("替换|已选择|出售|强化素材|操作失败|是否|购买|更换中|移除|解除"));
                }
            }
            boolean hasYard=false;
            JSONArray content=p.getJSONArray("lines");
            for(int i=0;i<content.length();i++)
                if(content.getJSONObject(i).getString("text").matches("开始建造|开始开发"))hasYard=true;
            unreadFactory=hasYard&&next==null?unreadFactory+1:0;
            if(unreadFactory>=8)throw new IllegalStateException("工厂页库存或空位不清，没有提交");
            if(next!=null&&next.equals(previous)){
                if(++returns>4)throw new IllegalStateException("未能从检查页返回母港");
                d.stage("返回母港");
                int[] a=action(next,p);
                if(!d.move(a[0],a[1],a[0],a[1],0))throw new IllegalStateException("返回母港已中断");
                previous=null;titles=0;SystemClock.sleep(1700);continue;
            }
            previous=next;
            frames++;
            int lines=p.getJSONArray("lines").length();
            maxLines=Math.max(lines,maxLines);
            blanks=p.optBoolean("blank")?blanks+1:0;
            if(frames<=3||frames%5==0)android.util.Log.i("LadyLexStatus","startup "+p.getInt("width")+"x"+p.getInt("height")+
                " frame="+frames+" flat="+blanks+" labels="+lines+" title="+p.optBoolean("enter"));
            if(blanks>=9&&until-SystemClock.elapsedRealtime()<47000)
                throw new IllegalStateException("系统截图连续为空白，未操作，请检查模拟器显示设置");
            if(!entered&&p.optBoolean("enter",false)){
                if(++titles>=2){
                    int x=Math.round(1698*p.getInt("width")/1920f);
                    int y=Math.round(935*p.getInt("height")/1080f);
                    if(!d.move(x,y,x,y,0))throw new IllegalStateException("标题页切换，已停止");
                    entered=true;
                    d.stage("正在进港");
                    SystemClock.sleep(1800);
                }
            }else titles=0;
            SystemClock.sleep(550);
        }
        throw new IllegalStateException("未确认母港，已读 "+frames+" 帧，最多 "+maxLines+" 条文字");
    }
    static void confirmYardTab(JSONObject p,String isolated)throws Exception{
        if(!"建造".equals(isolated))return;
        JSONArray rows=p.getJSONArray("lines");
        int w=p.getInt("width"),h=p.getInt("height");
        int others=0,header=-1;
        boolean station=false;
        for(int j=0;j<rows.length();j++){
            Line r=new Line(rows.getJSONObject(j),w,h);
            if(r.x>1422&&r.x<1608&&r.score>=.88&&rowIndex(r.y,318)>=0&&
               r.text.matches("开始建造|开始开发"))station=true;
            if(r.y>=78)continue;
            if(Math.abs(r.x-300)<61){
                if(header>=0||!r.text.matches("建造|建造完[成戍咸]?|建造完成[!！]"))return;
                header=j;
            }else if(r.score>=.87){
                if(r.text.equals("解装")&&Math.abs(r.x-548)<48)others|=1;
                if(r.text.equals("开发")&&Math.abs(r.x-795)<48)others|=2;
                if(r.text.equals("废弃")&&Math.abs(r.x-1042)<48)others|=4;
            }
        }
        if(!station||others!=7)return;
        JSONObject tab=new JSONObject().put("text",isolated).put("score",.93).put("box",new JSONArray(new int[]{
            Math.round(289*w/1920f),Math.round(20*h/1080f),Math.round(120*w/1920f),Math.round(60*h/1080f)}));
        if(header==-1)rows.put(tab);else rows.put(header,tab);
    }
    private void yardDiagnostics(JSONObject p)throws Exception{
        DailyPage view=new DailyPage(p);
        if(!view.has("开始建造|开始开发"))return;
        int tabs=0,stock=0,buttons=0,bad=0,blocked=0,head=0;
        for(Line raw:view.rows){
            Line r=yardTab(raw,p.getInt("width"),p.getInt("height"));
            if(r.y<75&&Math.abs(r.x-300)<70)
                head=r.text.equals("建造")?1:r.text.contains("建造")?2:r.text.contains("完成")?3:4;
            if(r.y<75&&r.score>=.86&&r.text.matches("建造|解装|开发|废弃"))tabs++;
            int n=slot(r);
            if(n!=-1)android.util.Log.i("LadyLexStatus","yard field="+n+" icon="+iconColumn(r)+
                " x="+Math.round(r.x)+" y="+Math.round(r.y)+" width="+r.raw.getJSONArray("box").getInt(2)+
                " digits="+r.text.length()+" confidence="+Math.round(r.score*100));
            if(n>=0&&r.score>=.86)stock|=1<<n;
            else if(n!=-1)bad++;
            if(r.text.startsWith("开始建造")||r.text.startsWith("开始开发"))buttons++;
            if(stop.matcher(r.text).find()){
                if(r.text.startsWith("点击开始")){
                    if(!r.text.matches("点击开始建造|点击开始开发")||r.score<.86||r.x<=1380||r.x>=1550||
                        rowIndex(r.y,232)<0)blocked|=1;
                }else blocked|=2;
            }
        }
        android.util.Log.i("LadyLexStatus","yard header="+head+" tabs="+tabs+" counts="+stock+" extra="+bad+
            " buttons="+buttons+" blocked="+blocked);
    }
    static void refineYard(Vision v,JSONObject p,Bitmap b)throws Exception{
        JSONArray data=p.getJSONArray("lines");
        Set<String> tabs=new HashSet<>();
        int w=p.getInt("width"),h=p.getInt("height");
        JSONObject[] number=new JSONObject[3];
        for(int i=0;i<data.length();i++){
            JSONObject raw=data.getJSONObject(i);
            if(raw.getJSONArray("box").getInt(1)>h*.18)continue;
            Line r=new Line(raw,w,h);
            r=yardTab(r,w,h);
            if(r.y<82&&r.score>.82&&r.text.matches("建造|解装|开发|废弃"))tabs.add(r.text);
            int s=slot(r);
            if(s>=0){
                if(number[s]!=null)return;
                number[s]=raw;
            }
        }
        if(tabs.size()==3&&tabs.containsAll(Arrays.asList("解装","开发","废弃"))){
            confirmYardTab(p,v.strip(b,289,20,409,80,.93));
            for(int j=0;j<data.length();j++){
                Line r=new Line(data.getJSONObject(j),w,h);
                if(r.y<75&&r.score>=.93&&r.text.equals("建造")&&Math.abs(r.x-300)<48)tabs.add("建造");
            }
        }
        if(tabs.size()!=4)return;
        for(int s=0;s<3;s++){
            JSONObject old=number[s];
            int x=1306+210*s;
            JSONObject hit=v.digits(b,x,107,x+144,172,true);
            if(hit==null)continue;
            Line r=new Line(hit,w,h);
            if(r.score<.92||slot(r)!=s)continue;
            if(old==null)data.put(hit);
            else if(r.text.equals(old.getString("text")))old.put("score",r.score);
            else throw new IllegalStateException("工厂库存局部读数不一致");
            // The full-screen detector may merge an icon and its adjacent
            // amount. Ignore an overlap only with an independent amount and
            // evidence of the icon itself. A different suffix is ambiguous.
            for(int i=data.length()-1;i>=0;i--){
                Line weak=new Line(data.getJSONObject(i),w,h);
                if(iconColumn(weak)!=s)continue;
                boolean suffix=weak.text.length()>r.text.length()&&weak.text.endsWith(r.text);
                boolean noisy=weak.score<.84&&Math.abs(weak.x-(1258+210*s))<=13&&weak.y<143;
                double edge=weak.x+weak.raw.getJSONArray("box").getInt(2)*1920.0/w;
                double expected=r.x+r.raw.getJSONArray("box").getInt(2)*1920.0/w;
                boolean same=r.text.equals(weak.text)&&Math.abs(edge-expected)<=12&&
                    Math.abs(weak.y-r.y)<=16&&weak.x+30<r.x;
                boolean colored=stockIcon(b,s);
                if(same&&colored||suffix&&(noisy||colored))data.remove(i);
                else android.util.Log.i("LadyLexStatus","yard overlap="+s+" agreed="+r.text.equals(weak.text)+
                    " edge="+Math.round(edge-expected)+" icon="+colored);
            }
        }
    }
    JSONObject fresh()throws Exception{
        if(!device.live())throw new IllegalStateException("游戏已离开前台");
        Bitmap b=device.frame();
        try{return readFrame(b);}finally{b.recycle();}
    }
    String taskReward()throws Exception{
        if(!device.live())throw new IllegalStateException("游戏已离开前台");
        Bitmap b=device.frame();
        try{
            DailyPage page=new DailyPage(readFrame(b));
            return page.taskReward(vision,b);
        }finally{b.recycle();}
    }
    Vision reportReader(){return vision;}
    JSONObject readFrame(Bitmap b)throws Exception{
        if(w==0){w=b.getWidth();h=b.getHeight();}
        if(w!=b.getWidth()||h!=b.getHeight())throw new IllegalStateException("屏幕大小改变，已停止检查");
        JSONObject result=vision.scan(b);
        Chart.refine(vision,b,result);
        refineYard(vision,result,b);
        if(!device.live())throw new IllegalStateException("游戏已离开前台");
        return result;
    }
    private String[] quantities(JSONObject p,String kind)throws Exception{
        String[] counts=new String[3];
        for(Line r:rows(p,kind)){
            int s=slot(r);
            if(s>=0)counts[s]=r.text;
        }
        return counts;
    }
    JSONObject sync()throws Exception{return current=fresh();}
    int maxPages()throws Exception{return rules.getInt("cardsMax");}
    private List<Line> scrollRows(JSONObject p)throws Exception{
        List<Line> labels=new ArrayList<>();
        for(Line r:rows(p,"cards"))if(r.text.startsWith("任务目标")&&r.x>420&&r.x<645&&
                r.y>109&&r.y<929&&r.score>=.73)labels.add(r);
        labels.sort(Comparator.comparingDouble(r->r.y));
        return labels;
    }
    boolean sameScroll(JSONObject a,JSONObject b)throws Exception{
        if(action("scroll",a)==null||action("scroll",b)==null)return false;
        List<Line> left=scrollRows(a),right=scrollRows(b);
        if(left.size()!=3||right.size()!=3)return false;
        for(int j=0;j<3;j++){
            Line x=left.get(j),y=right.get(j);
            if(!x.text.equals(y.text)||Math.abs(x.y-y.y)>8)return false;
        }
        return true;
    }
    void step(String name)throws Exception{step(name,null,null);}
    private void step(String name,String record,JSONArray pages)throws Exception{
        android.util.Log.i("LadyLexStatus","inspect "+name);
        int[] m=action(name,current);
        for(int wait=0;wait<3&&m==null&&name.matches("develop|buildTab|backFromYard|enterYard|backFromBattle");wait++){
            SystemClock.sleep(420);current=fresh();m=action(name,current);
        }
        JSONObject again;
        again=m!=null?fresh():current;
        if(name.equals("scroll")){
            for(int wait=0;wait<3&&!sameScroll(current,again);wait++){
                if(action("backFromQuest",again)==null)break;
                current=again;
                if(!RunSafety.waitFor(device::live,420))throw new IllegalStateException("翻页已中断");
                again=fresh();
            }
            if(!sameScroll(current,again))throw new IllegalStateException("任务列表未稳定，没有继续滑动");
            m=action(name,current);
        }
        if(m==null||!Arrays.equals(m,action(name,again))){
            if(name.matches("develop|buildTab|backFromYard"))yardDiagnostics(again);
            throw new IllegalStateException("未连续确认同一页面，已暂停检查（"+name+"）");
        }
        if(record!=null){
            if(!Arrays.equals(quantities(current,record),quantities(again,record)))
                throw new IllegalStateException("图纸或快建库存前后不同，请重新检查");
            pages.put(cleaned(record,again));
        }
        boolean ok=m.length==2?device.move(m[0],m[1],m[0],m[1],0):device.move(m[0],m[1],m[2],m[3],m[4]);
        if(!ok)throw new IllegalStateException("导航被中断，已停止检查");
        SystemClock.sleep(name.equals("sail")?2100:name.matches("quests|scroll|backFromQuest|backFromBattle|enterYard|backFromYard|closeMenu")?1550:1120);
        current=fresh();
    }
    int blueprintCount(JSONObject page)throws Exception{
        return Integer.parseInt(quantities(cleaned("shipStock",page),"shipStock")[0]);
    }
    int[] inventory(JSONObject page)throws Exception{
        String[] q=quantities(cleaned("shipStock",page),"shipStock");
        return new int[]{Integer.parseInt(q[0]),Integer.parseInt(q[1]),Integer.parseInt(q[2])};
    }
    void atHome()throws Exception{
        current=fresh();
        if(action("resources",current)==null)throw new IllegalStateException("未确认母港，停止日常");
    }
    void bind(Vision v,Vision.Device d){device=d;vision=v;}
    void enterLineup(Vision v,Vision.Device d)throws Exception{
        device=d;vision=v;
        device.stage("识别舰队");
        atHome();
        JSONObject again=fresh();
        if(action("quests",again)==null)throw new IllegalStateException("未连续确认母港");
        int x=Math.round(1574*w/1920f),y=Math.round(1012*h/1080f);
        if(!d.move(x,y,x,y,0))throw new IllegalStateException("进入船坞已取消");
        SystemClock.sleep(1870);
        current=fresh();
    }
    void openYard()throws Exception{
        atHome();step("openMenu");step("yardPanel");step("enterYard");
    }
    void leaveYard()throws Exception{
        current=fresh();step("backFromYard");
        if(action("closeMenu",current)!=null)step("closeMenu");
        atHome();
    }
    int blueprints(Vision v,Vision.Device d)throws Exception{
        vision=v;device=d;
        current=fresh();
        JSONArray pages=new JSONArray();
        yard(pages,true);
        return blueprintCount(pages.getJSONObject(0));
    }
    void yard(JSONArray pages)throws Exception{yard(pages,false);}
    private void yard(JSONArray pages,boolean shipOnly)throws Exception{
        device.stage(shipOnly?"建造前再次核对舰船蓝图":"建造、开发图纸与快建");
        step("openMenu");step("yardPanel");step("enterYard");
        if(shipOnly)step("backFromYard","shipStock",pages);
        else{
            step("develop","shipStock",pages);
            step("buildTab","gearStock",pages);
            step("backFromYard");
        }
        if(action("closeMenu",current)!=null)step("closeMenu");
        if(action("resources",current)==null)throw new IllegalStateException("已读图纸，请确认是否回到母港");
    }
    void tasks(Vision v,Vision.Device d,JSONArray pages)throws Exception{
        vision=v;device=d;
        device.stage("港区资源");
        current=fresh();
        step("resources");pages.put(cleaned("stock",current));step("closeResources");
        step("quests");
        String[] tabs={"day","week","events"},names={"日常任务","周常任务","限时任务"};
        int limit=rules.getInt("cardsMax");
        for(int i=0;i<tabs.length;i++){
            device.stage(names[i]);step(tabs[i]);
            Set<List<String>> seen=new HashSet<>();
            for(int n=0;n<limit;n++){
                JSONObject result=cleaned("quests",current);
                JSONArray lines=result.getJSONArray("lines");
                List<String> key=new ArrayList<>();
                for(int q=0;q<lines.length();q++){
                    String text=lines.getJSONObject(q).getString("text");
                    if(text.startsWith("任务目标"))key.add(text);
                }
                Collections.sort(key);
                if(key.isEmpty()||!seen.add(key))break;
                pages.put(result);
                if(n+1==limit||action("scroll",current)==null)break;
                step("scroll");
            }
        }
        step("backFromQuest");
        if(action("resources",current)==null)atHome();
    }
    void run(Vision v,Vision.Device d,JSONArray pages)throws Exception{
        tasks(v,d,pages);
        device.stage("战役和核心");
        step("sail");step("battle");
        for(int attempt=0;attempt<4&&action("backFromBattle",current)==null;attempt++){
            SystemClock.sleep(490);current=fresh();
        }
        pages.put(cleaned("battle",current));step("backFromBattle");
        if(action("resources",current)==null)throw new IllegalStateException("已读完，请核对是否回到母港");
    }
}
