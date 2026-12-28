package io.ladylex.assistant;

import android.graphics.Bitmap;
import java.util.Locale;
import org.json.JSONObject;

/** Positive evidence from the own-fleet result cards. Never infer HP from fuel or ammunition. */
final class BattleReport {
    private BattleReport(){}
    private static boolean levelMatch(String text,int level){
        if(text==null)return false;
        String value=Chart.normalize(text).toUpperCase(Locale.ROOT).replace(".","");
        return value.equals("LV"+level)||level<120&&value.equals("LV"+(level+1));
    }
    private static int member(DailyPage page,JSONObject ship,int slot,Bitmap image,Vision reader)throws Exception{
        String name=Passage.normalize(ship.getString("name")),type=ship.getString("type");
        int level=ship.getInt("level"),names=0,types=0,levels=0;
        for(Inspection.Line r:page.rows){
            double y=r.y-slot*150;
            if(r.x>=117&&r.x<331&&y>132&&y<202){
                if(r.score>=.83&&name.equals(Passage.normalize(r.text)))names++;
                else if(r.score>.91)names=-10;
            }else if(r.x>=482&&r.x<608&&y>132&&y<205){
                if(r.score>=.82&&levelMatch(r.text,level))levels++;
                else if(r.score>.91)levels=-10;
            }else if(r.x>504&&r.x<626&&y>204&&y<267){
                if(r.score>=.82&&r.text.equals(type))types++;
                else if(r.score>.91)types=-10;
            }
        }
        if(reader!=null){
            int dy=slot*150;
            if(names==0){
                String text=reader.strip(image,149,dy+151,497,dy+210,.89);
                if(text!=null&&name.equals(Passage.normalize(text)))names=1;
            }
            if(levels==0&&levelMatch(reader.strip(image,523,dy+155,646,dy+203,.88),level))levels=1;
            if(types==0&&type.equals(reader.strip(image,533,dy+220,653,dy+272,.89)))types=1;
        }
        return (names==1?1:0)|(levels==1?2:0)|(types==1?4:0);
    }
    private static boolean grade(Inspection.Line r,boolean includeLoss){
        if(r.x<=864||r.x>=1522||r.y<=473||r.y>=769||r.score<(includeLoss?.8:.9))return false;
        return r.text.matches("(?:胜利|完胜|小胜|战术性?胜利)[！!。]?")||
            includeLoss&&r.text.matches("(?:战术性?)?(?:败北|失败)[！!。]?");
    }
    // A summary can be closed. It never authorizes movement on its own.
    static boolean victory(DailyPage p,Passage plan)throws Exception{
        if(!summary(p,plan)||p.has("败北|失败|小破|中破|大破|重伤|损管|撤退|严重|危险"))return false;
        for(Inspection.Line r:p.rows)
            if(grade(r,false))
                return true;
        return false;
    }
    static boolean summary(DailyPage p,Passage plan)throws Exception{
        if(!p.plain()||!p.at("战斗结果",844,67)||p.count("战斗结果")!=1||
           p.only("第"+"零一二三四".charAt(plan.fleet)+"舰队",175,41,455,135)==null||
           p.has("演习|是否|继续战斗|追击|夜战|修理|获得道具|损管|出征准备|升级剩余经验|使用|前进|回港"))return false;
        int controls=0,members=0,outcome=0;
        for(Inspection.Line r:p.rows){
            if(r.text.matches("点击继续[.。…·]*")&&r.x>1570&&r.x<1820&&r.y>898&&r.y<1035&&r.score>=.78)controls++;
            if(grade(r,true))outcome++;
        }
        for(int i=0;i<6;i++)if(member(p,plan.roster.getJSONObject(i),i,null,null)==7)members++;
        return members>=5&&controls==1&&outcome==1;
    }
    private static boolean green(int argb){
        int red=argb>>16&255,green=argb>>8&255,blue=argb&255;
        return red<112&&green>129&&green>red+60&&green>blue+46&&blue<128;
    }
    private static boolean band(Bitmap frame,int index){
        // The first slice can lie under the movable stop button. Verify the middle
        // through 69% of the calibrated width, plus a non-green border under it.
        int w=frame.getWidth(),h=frame.getHeight(),bottom=284+150*index;
        for(int section=0;section<7;section++){
            int hits=0,edge=0;
            for(int k=0;k<12;k++){
                int x=Math.round((242+36*section+3*k)*w/1920f);
                for(int j=-2;j<=2;j+=2){
                    int y=Math.round((bottom+j)*h/1080f);
                    if(green(frame.getPixel(x,y)))hits++;
                }
                if(green(frame.getPixel(x,Math.round((bottom+12)*h/1080f))))edge++;
            }
            if(hits<32||edge>1)return false;
        }
        return true;
    }
    static boolean allBands(Bitmap frame){
        if(frame==null||frame.getHeight()<640||Math.abs((double)frame.getWidth()/frame.getHeight()-16.0/9)>.018)return false;
        for(int i=0;i<6;i++)if(!band(frame,i))return false;
        return true;
    }
    static int read(DailyPage p,Bitmap frame,Passage plan)throws Exception{return read(p,frame,plan,null);}
    static int read(DailyPage p,Bitmap frame,Passage plan,Vision reader)throws Exception{
        if(frame==null||frame.getHeight()<640||Math.abs((double)frame.getWidth()/frame.getHeight()-16.0/9)>.018||
           frame.getWidth()!=p.page.getInt("width")||frame.getHeight()!=p.page.getInt("height")||
           (Arena.outcome(p)!=1&&!victory(p,plan))||p.has("败北|失败")||
           !p.at("战斗结果",844,67)||p.only("第"+"零一二三四".charAt(plan.fleet)+"舰队",175,41,455,135)==null||
           p.has("大破|中破|重伤|损管|沉没|严重|撤离|无法作战|危险"))return 0;
        int mask=0;
        for(int i=0;i<6;i++){
            int flags=member(p,plan.roster.getJSONObject(i),i,frame,reader)|(band(frame,i)?8:0);
            if(flags==15)mask|=1<<i;
            else if(reader!=null)android.util.Log.i("LadyLexStatus","sea slot="+(i+1)+" checks="+flags);
        }
        return mask;
    }
    // Compare in tenths of a percent. A detour costs whole fuel units even
    // on failure. No tolerances: for a confirmed 15-unit tank after three
    // daytime fights and one detour, (15-9-2)/15 is displayed as 26.7%.
    private static boolean exact(String value,int tenths){
        return value.equals((tenths/10)+"."+(tenths%10)+"%")||
            tenths%10==0&&value.equals((tenths/10)+"%");
    }
    private static int oilTenths(Passage plan,int battles,int attempts)throws Exception{
        int ordinary=1000-200*battles-100*attempts;
        if(plan==null||attempts!=1||!plan.code.matches("2-6|7-5"))return ordinary;
        for(int i=0;i<plan.roster.length();i++){
            JSONObject r=plan.roster.getJSONObject(i);
            if(!"驱逐".equals(r.getString("type"))||!Chart.normalize(r.getString("name")).matches("雷改?"))continue;
            int capacity=15;
            int units=capacity-battles*(capacity/5)-attempts*((capacity+9)/10);
            return (1000*units+capacity/2)/capacity;
        }
        return ordinary;
    }
    interface GaugeReader {String read(boolean fuel,int pad)throws Exception;}
    static GaugeReader local(Bitmap image,Vision reader){
        if(image==null||reader==null)return null;
        return (fuel,pad)->{
            int top=fuel?583:520;
            return reader.strip(image,1149-pad,top-9-pad,1311+pad,top+47+pad,.93);
        };
    }
    private static boolean corroborate(GaugeReader reader,boolean fuel,int expected)throws Exception{
        if(reader==null)return false;
        for(int pad:new int[]{0,4}){
            String text=reader.read(fuel,pad);
            if(text==null||!exact(Chart.normalize(text),expected))return false;
        }
        return true;
    }
    private static boolean enough(DailyPage p,Passage plan,int battles,int attempts,GaugeReader reader)throws Exception{
        if(battles<1||battles>4||attempts<0||attempts>3||plan!=null&&attempts>SeaBattle.detourLimit(plan.code))return false;
        int rounds=1000-200*battles,oil=oilTenths(plan,battles,attempts);
        if(oil<=0)return false;
        boolean[] seen=new boolean[2],matched=new boolean[2];
        for(Inspection.Line r:p.rows){
            String t=Chart.normalize(r.text);
            int row=Math.abs(520-r.y)<24?0:Math.abs(583-r.y)<24?1:-1;
            boolean gauge=r.x>=1090&&r.x<=1295&&row>=0;
            if(!t.contains("%")&&!(gauge&&t.matches("[0-9.]+")))continue;
            if(!gauge||seen[row])return false;
            seen[row]=true;
            int expected=row==0?rounds:oil;
            if(t.contains("%")){
                if(!exact(t,expected))return false;
                matched[row]=r.score>=.88;
            }else if(!exact(t+"%",expected))return false;
        }
        return (matched[0]||corroborate(reader,false,rounds))&&(matched[1]||corroborate(reader,true,oil));
    }
    static String gaugeLog(DailyPage p){
        StringBuilder out=new StringBuilder();
        for(Inspection.Line r:p.rows){
            String t=Chart.normalize(r.text);
            if(r.x<1080||r.x>1340||r.y<475||r.y>614)continue;
            out.append(r.y<556?"a":"f").append(t.matches("(?:100|[0-9]{1,2})(?:[.][0-9])?%")?t:"?")
              .append('@').append((int)r.x).append('/').append((int)r.y).append('/').append((int)(r.score*100)).append(' ');
        }
        return out.toString();
    }
    static boolean permit(DailyPage p,Passage plan,int battles,int attempts,int earlier,int later,GaugeReader reader)throws Exception{
        return permit(p,plan.code,battles,attempts,earlier,later,reader,plan);
    }
    static boolean permit(DailyPage p,String map,int battles,int earlier,int later)throws Exception{
        return permit(p,map,battles,0,earlier,later);
    }
    static boolean permit(DailyPage p,String map,int battles,int attempts,int earlier,int later)throws Exception{
        return permit(p,map,battles,attempts,earlier,later,null);
    }
    static boolean permit(DailyPage p,String map,int battles,int attempts,int earlier,int later,GaugeReader reader)throws Exception{
        return permit(p,map,battles,attempts,earlier,later,reader,null);
    }
    private static boolean permit(DailyPage p,String map,int battles,int attempts,int earlier,int later,GaugeReader reader,Passage plan)throws Exception{
        return earlier==63&&later==63&&SeaBattle.decision(p,map)&&
            !p.has("大破|中破|受损|小破|重伤|严重|危险|撤离|无法作战|休整|损管|警告|修理")&&
            enough(p,plan,battles,attempts,reader);
    }
}
