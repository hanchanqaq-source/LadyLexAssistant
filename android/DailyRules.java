package io.ladylex.assistant;

import android.content.SharedPreferences;
import java.text.Normalizer;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Limits and evidence for a single run. Neither a saved checkbox nor a missing card proves it is due. */
final class DailyRules {
    final int count,reserve,fleet,supplyFleet;
    final boolean supply,repair,expedition,claim,exercise,skipSubs,refreshSubs;
    final String target,formation,resume;
    DailyRules(JSONObject plan){
        if(plan==null||plan.length()!=11+(plan.has("resume")||plan.has("supplyFleet")?1:0)+(plan.has("refreshSubs")?1:0))throw new IllegalArgumentException("本轮选项无效");
        resume=plan.optString("resume","");
        count=integer(plan,"count",0,1);reserve=integer(plan,"reserve",1,9999999);
        supply=flag(plan,"supply");repair=flag(plan,"repair");
        if(plan.has("supplyFleet")&&(!supply||plan.has("resume")))throw new IllegalArgumentException("未确认日常补给");
        supplyFleet=plan.has("supplyFleet")?integer(plan,"supplyFleet",1,4):3;
        expedition=flag(plan,"expedition");claim=flag(plan,"claim");
        exercise=flag(plan,"exercise");skipSubs=flag(plan,"skipSubs");
        refreshSubs=plan.has("refreshSubs")&&flag(plan,"refreshSubs");
        if(plan.has("refreshSubs")&&(!exercise||!skipSubs||plan.has("resume")))
            throw new IllegalArgumentException("换对手仅限本轮避开潜艇");
        fleet=integer(plan,"fleet",1,4);
        if(!(plan.opt("target") instanceof String)||!(plan.opt("formation") instanceof String))throw new IllegalArgumentException("日常选项格式有误");
        target=plan.optString("target");formation=plan.optString("formation");
        if(!formation.matches("单纵阵|复纵阵|轮型阵|梯形阵|单横阵")||target.length()>32||count==0&&!target.isEmpty())
            throw new IllegalArgumentException("日常编队或目标无效");
        if(plan.has("resume")&&(!(plan.opt("resume") instanceof String)||resume.trim().isEmpty()||resume.length()>25||
                count>0||!exercise||supply||repair||expedition||claim))throw new IllegalArgumentException("只可继续当前演习");
        if(count==0&&!exercise&&!supply&&!repair&&!expedition&&!claim)throw new IllegalArgumentException("未勾选日常");
    }
    static int waitMinutes(JSONObject plan){
        if(plan==null||plan.length()!=1)throw new IllegalArgumentException("等待选项无效");
        int n=integer(plan,"minutes",15,240);
        if(n!=15&&n!=30&&n!=60&&n!=120&&n!=240)throw new IllegalArgumentException("等待时长无效");
        return n;
    }
    private static int integer(JSONObject p,String name,int min,int max){
        Object n=p.opt(name);
        if(!(n instanceof Integer)||(Integer)n<min||(Integer)n>max)throw new IllegalArgumentException("本轮数量无效");
        return (Integer)n;
    }
    private static boolean flag(JSONObject p,String name){
        Object value=p.opt(name);
        if(!(value instanceof Boolean))throw new IllegalArgumentException("本轮开关无效");
        return (Boolean)value;
    }
    static final class Goals {
        private static final String[][] KEYS={
            {"first","击退敌军舰队","舰队出征,获得一次胜利","1","d_first"},
            {"repair","舰队休整","进行5次修理","5","d_repair"},
            {"supply","舰队补给","进行10次补给","10","d_supply"},
            {"daily","[建造]新船只","进行1次船只建造","1","d_build"},
            {"week","补充舰队船只","进行7次船只建造","7","w_build"},
            {"event","让港区更热闹","进行12次建造","12"},
            {"arena","常规[演习]","获得1次舰队演习胜利","1","d_exercise"},
            {"arena3","胜利的滋味","获得3次舰队演习胜利","3","d_exercise2"},
            {"trip","常规[远征]","完成3次远征","3","d_expedition"},
            {"great","[远征]大成功!","获得3次远征大成功","3","d_great"},
            {"trips","大规模远征作战","进行50次远征","50","w_expedition"},
            {"more","食材全带走","进行25次远征","25"},
            {"d_boss","击破敌军主力","舰队出征,击破任意关卡最终节点敌军舰队","1"},
            {"d_wins","击退敌军舰队10次","舰队出征,获得10次战斗胜利","10"},
            {"d_develop","[开发]新装备","进行3次装备开发","3"},
            {"d_enhance","[强化]船只","进行5次船只强化","5"},
            {"d_cook","食堂开饭","在生活区的食堂制作1次料理","1"},
            {"w_wins","大获全胜","舰队出征,获得20场战斗胜利(任意关卡)","20"},
            {"w_sinks","打击敌军","舰队出征,在战斗中击沉60艘敌军任意船只(任意关卡)","60"},
            {"w_develop","补充舰队装备","进行7次装备开发","7"},
            {"w_enhance","[强化]舰队","进行30次船只强化","30"},
            {"w_cook","港区食神","在生活区的食堂制作5次料理","5"},
            {"w_exercise","大规模[演习]","进行20次舰队演习","20"}
        };
        static String receipt(String tab,String name,String target){
            if(!"day".equals(tab)&&!"week".equals(tab))return null;
            for(String[] spec:KEYS){
                if(!spec[1].equals(name)||!spec[2].equals(target))continue;
                String id=spec.length==5?spec[4]:spec[0];
                if(id.startsWith(tab.equals("day")?"d_":"w_"))
                    return "quest:"+id+":"+spec[3];
            }
            return null;
        }
        private final Map<String,Integer> missing=new HashMap<>();
        int due(String key){return Math.max(0,missing.getOrDefault(key,0));}
        boolean unseen(String key){return !missing.containsKey(key);}
        boolean checkAfterClaim(boolean supply,boolean repair){
            return missing.getOrDefault("first",-1)==0&&(supply&&unseen("supply")||repair&&unseen("repair"));
        }
        String skipReason(String key){
            String name=key.equals("repair")?"修理":"补给";
            if(!unseen(key))return name+(missing.get(key)==0?"任务已完成":"进度不清，跳过");
            if(due("first")==1)return name+"等出征首胜后开放";
            if(missing.getOrDefault("first",-1)==0)return name+"待首胜领奖后核对";
            return "未读到"+name+"任务";
        }
        int builds(){
            if(missing.containsKey("daily"))return due("daily");
            return Math.max(due("week"),due("event"));
        }
        boolean expeditions(){return due("trip")+due("trips")+due("great")+due("more")>0;}
        int practice(){
            if(missing.getOrDefault("arena",0)<0||missing.getOrDefault("arena3",0)<0)return 0;
            return due("arena")>0?1:due("arena3");
        }
        boolean nextPractice(Goals later,boolean exerciseSelected,boolean firstReward){
            return exerciseSelected&&firstReward&&missing.getOrDefault("arena",-1)>=0&&
                unseen("arena3")&&later.unseen("arena")&&later.due("arena3")>0;
        }
        boolean anotherWin(Goals later){
            int before=practice();
            return before>=2&&before<=3&&later.due("arena")==0&&
                later.practice()==before-1&&later.due("arena3")==before-1;
        }
        private static int remaining(String bar,int max){
            if(!bar.matches("[0-9]{1,3}%"))return -1;
            int value=Integer.parseInt(bar.substring(0,bar.length()-1)),result=-1;
            for(int i=0;i<=max;i++)if(i*100/max==value||Math.round(i*100f/max)==value){
                if(result>=0)return -1;
                result=max-i;
            }
            return result;
        }
        private static String norm(Inspection.Line r){
            return Normalizer.normalize(r.text,Normalizer.Form.NFKC).replaceAll("\\s+","");
        }
        private int read(List<Inspection.Line> lines,Inspection.Line goal,String[] spec){
            int labels=0,bars=0,numbers=0,ready=0,answer=-1;
            if(goal.score<.87)return -1;
            for(Inspection.Line r:lines){
                String text=norm(r);
                double diff=goal.y-r.y;
                if(r.score>=.85&&text.equals(spec[1])&&Math.abs(r.x-goal.x)<60&&diff>42&&diff<115)labels++;
                if(r.x<1380||r.x>1830)continue;
                if(text.equals("领取奖励")&&Math.abs(diff+40)<48)ready++;
                if(diff<39||diff>108||!text.matches("(?:任务完成度:?)?(?:[0-9]{1,3}%)?"))continue;
                if(r.score<.83)return -1;
                if(text.startsWith("任务完成度"))bars++;
                if(text.endsWith("%")){
                    numbers++;
                    answer=remaining(text.replaceFirst("^任务完成度:?",""),Integer.parseInt(spec[3]));
                }
            }
            if(labels!=1)return -1;
            if(ready==1&&bars==0&&numbers==0)return 0;
            return ready==0&&bars==1&&numbers==1?answer:-1;
        }
        void add(JSONObject page)throws Exception{
            List<Inspection.Line> rows=new ArrayList<>();
            JSONArray lines=page.getJSONArray("lines");
            for(int i=0;i<lines.length();i++)
                rows.add(new Inspection.Line(lines.getJSONObject(i),page.getInt("width"),page.getInt("height")));
            for(Inspection.Line goal:rows){
                if(goal.x<=420||goal.x>=645||goal.y<126||goal.y>927)continue;
                String text=norm(goal).replaceFirst("^任务目标:?","");
                if(text.equals("舰队出征,获得")){
                    int ends=0;
                    for(Inspection.Line r:rows)
                        if(Math.abs(r.y-goal.y)<16&&r.x>735&&r.x<840&&r.score>=.90&&norm(r).equals("一次胜利"))ends++;
                    if(ends!=1)continue;
                    text+="一次胜利";
                }
                for(String[] spec:KEYS){
                    if(!text.equals(spec[2]))continue;
                    int value=read(rows,goal,spec);
                    missing.merge(spec[0],value,(a,b)->a.equals(b)?a:-1);
                }
            }
        }
    }

    // Day rollover at 03:00 in China, matching the checklist. Charge before
    // dispatch so stopping, losing a callback or installing an update cannot duplicate an order.
    static final class Book {
        private final DailyRules rules;
        private final SharedPreferences db;
        private final long day=today();
        private static long today(){return Main.dailyDate();}
        Book(DailyRules rules,SharedPreferences db){this.rules=rules;this.db=db;}
        int used(){return db.getLong("day",0)==day?db.getInt("orders",0):0;}
        int allowed(int stock,int due){
            if(today()!=day||day<db.getLong("day",0)||used()<0||db.contains("before")||stock<1||stock>9999999)return 0;
            return Math.max(0,Math.min(due,Math.min(stock-rules.reserve,rules.count-used())));
        }
        void beforeTap(int[] inventory,int remaining){
            if(inventory.length!=3||allowed(inventory[0],remaining)<1||inventory[1]<0||inventory[2]<0)
                throw new IllegalStateException("建造上限或保留量不足");
            if(!db.edit().remove("orderBalance").putLong("day",day).putInt("orders",used()+1).putInt("before",inventory[0])
                  .putInt("speed",inventory[1]).putInt("gems",inventory[2]).commit())
                throw new IllegalStateException("本轮用量无法保存，未提交建造");
        }
        boolean reconcile(int[] current){
            if(!db.contains("before"))return true;
            if(current.length!=3||current[0]!=db.getInt("before",0)-1||current[1]!=db.getInt("speed",-1)||
               current[2]!=db.getInt("gems",-1))return false;
            return db.edit().putInt("orderBalance",current[0]).remove("before").remove("speed").remove("gems").commit();
        }
    }
}
