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
    private static int rowIndex(double y,int first){
        for(int i=0;i<4;i++)if(Math.abs(y-first-211*i)<42)return i;
        return -1;
    }
    private static int slot(Line r){
        if(!(r.x>1185&&r.x<1820&&r.y>99&&r.y<186&&r.text.matches("[0-9]{1,6}")))return -1;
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
            for(int i=0;i<3;i++)if(Math.abs(ys.get(i)-230-270*i)>=62)return false;
            return true;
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
    private JSONObject fresh()throws Exception{
        if(!device.live())throw new IllegalStateException("游戏已离开前台");
        Bitmap b=device.frame();
        try{
            if(w==0){w=b.getWidth();h=b.getHeight();}
            if(w!=b.getWidth()||h!=b.getHeight())throw new IllegalStateException("屏幕大小改变，已停止检查");
            JSONObject result=vision.scan(b);
            if(!device.live())throw new IllegalStateException("游戏已离开前台");
            return result;
        }finally{b.recycle();}
    }
    private String[] quantities(JSONObject p,String kind)throws Exception{
        String[] counts=new String[3];
        for(Line r:rows(p,kind)){
            int s=slot(r);
            if(s>=0)counts[s]=r.text;
        }
        return counts;
    }
    private void step(String name)throws Exception{step(name,null,null);}
    private void step(String name,String record,JSONArray pages)throws Exception{
        int[] m=action(name,current);
        JSONObject again;
        if(m==null||!Arrays.equals(m,action(name,again=fresh())))throw new IllegalStateException("未连续确认同一页面，已暂停检查");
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
    void run(Vision v,Vision.Device d,JSONArray pages)throws Exception{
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
        step("backFromQuest");device.stage("战役和核心");
        step("sail");step("battle");
        pages.put(cleaned("battle",current));step("backFromBattle");
        if(action("resources",current)==null)throw new IllegalStateException("已读完，请核对是否回到母港");
    }
}
