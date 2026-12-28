package io.ladylex.assistant;

import android.content.Context;
import java.util.*;
import java.util.regex.*;
import org.json.*;

/** Confirm that the observed, occupied slots still support the proposed combat role.
 *  A multiset match never grants permission to move, scrap, lock or unlock any item. */
final class KitEvidence {
    private static final Pattern VALUE=Pattern.compile("^(火力|轰炸|鱼雷|对空|对潜|命中|回避|耐久|装甲|幸运|航速|索敌|射程)([-+]?\\d+(?:\\.\\d+)?|长|中|超长|短)$");
    private final JSONObject gear;
    private final Set<String> complete=new HashSet<>();
    KitEvidence(Context ctx)throws Exception{
        String text=Vision.read(ctx.getAssets().open("catalog.js"));
        gear=new JSONObject(text.substring(text.indexOf('{'),text.lastIndexOf('}')+1)).getJSONObject("gear");
        for(Iterator<String> it=gear.keys();it.hasNext();)complete.add(label(it.next()));
    }
    private static String label(String s){
        return Passage.normalize(s).replace("(装备)","").replaceAll("[丨|:‘’“”'\"]","");
    }
    private static int overlap(String s,String other){
        String loop=other+other;
        for(int size=Math.min(s.length(),other.length());size>=2;size--)
            for(int i=0;i+size<=s.length();i++)if(loop.contains(s.substring(i,i+size)))return size;
        return 0;
    }
    boolean supports(String name,JSONArray frames,int j)throws Exception{
        if(frames==null||frames.length()<2||!gear.has(name))return false;
        JSONObject props=gear.getJSONArray(name).getJSONObject(1);
        String target=label(name);
        int exact=0,partial=0,agree=0,best=0;
        Set<String> fields=new HashSet<>(),parts=new HashSet<>();
        for(int f=0;f<frames.length();f++){
            JSONObject slot=frames.getJSONArray(f).getJSONObject(j);
            if(!Boolean.TRUE.equals(slot.opt("on")))return false;
            boolean found=false;int fragment=0;
            for(String key:new String[]{"name","caption"}){
                String caption=label(slot.optString(key,""));
                if(caption.length()<2)continue;
                if(target.equals(caption))found=true;
                else if(complete.contains(caption))return false;
                int n=overlap(caption,target);
                fragment=Math.max(fragment,n);
                if(n>=2)parts.add(caption);
            }
            if(found)exact++;
            if(fragment>=2)partial++;
            best=Math.max(fragment,best);
            JSONArray stats=slot.getJSONArray("stats");
            boolean known=false;
            for(int k=0;k<stats.length();k++){
                String row=Chart.normalize(stats.getString(k)).replace(":","").replace('−','-');
                Matcher m=VALUE.matcher(row);
                if(!m.matches())continue;
                String field=m.group(1),value=m.group(2);
                if(!props.has(field))return false;
                if(field.equals("射程")){
                    if(!value.equals(props.getString(field)))return false;
                }else if(!value.matches("[-+]?\\d+(?:\\.\\d+)?")||Double.parseDouble(value)!=props.getDouble(field))return false;
                fields.add(field);known=true;
            }
            if(known)agree++;
        }
        return exact>=2||partial>=2&&agree>=2&&(best>=4||best>=3&&(fields.size()>1||parts.size()>1))||
            best>=5&&partial>=2&&agree>0;
    }
    private boolean matched(boolean[][] table,int row,int used){
        if(row==table.length)return true;
        for(int i=0;i<table.length;i++)if((used&(1<<i))==0&&table[row][i]&&matched(table,row+1,used|(1<<i)))return true;
        return false;
    }
    boolean matches(JSONArray expected,JSONArray frames)throws Exception{
        int total=expected.length();
        if(total<2||total>4)return false;
        boolean[][] table=new boolean[total][total];
        for(int j=0;j<total;j++)for(int k=0;k<total;k++)
            table[j][k]=supports(expected.getString(k),frames,j);
        return matched(table,0,0);
    }
    static boolean needsEscort(String code){
        return "2-6".equals(code)||"7-4".equals(code)||"7-5".equals(code);
    }
    boolean escort(String hull,JSONArray loadout)throws Exception{
        if(!"驱逐".equals(hull)&&!"轻巡".equals(hull))return false;
        for(int i=0;i<loadout.length();i++){
            String category=gear.getJSONArray(loadout.getString(i)).getString(0);
            if(category.equals("声纳")||category.equals("反潜装备"))return true;
        }
        return false;
    }
    void requireReady(Passage plan,JSONObject team)throws Exception{
        team.remove("verifiedLoadout");
        String block=plan.checkTeam(team);
        if(!block.isEmpty())throw new IllegalStateException(block+"，未出征");
        boolean shortWay=plan.northShortcut();
        if("2-6".equals(plan.code)&&!"战巡".equals(plan.roster.getJSONObject(0).getString("type"))&&!shortWay)
            throw new IllegalStateException("北方地区编队未核实，未出征");
        int fighters=0,carriers=0,bb=0,confirmed=0;
        boolean antiSub=false;
        for(int i=0;i<6;i++){
            JSONObject ship=plan.roster.getJSONObject(i);
            JSONArray eq=ship.getJSONArray("gear");
            JSONObject observation=team.getJSONArray("ships").getJSONObject(i);
            if(!matches(eq,observation.getJSONArray("outfit")))throw new IllegalStateException("第"+(i+1)+"位装备名称或属性待核对，未出征");
            confirmed+=eq.length();
            String type=ship.getString("type");
            antiSub|=escort(type,eq);
            Set<String> types=new HashSet<>();
            int medium=0;
            for(int j=0;j<eq.length();j++){
                String kind=gear.getJSONArray(eq.getString(j)).getString(0);
                if(kind.equals("常规战斗机")&&type.matches("航母|装母|轻母"))fighters++;
                if("中型主炮（重）".equals(kind))medium++;
                types.add(kind);
            }
            if(shortWay&&i==0&&("重巡".equals(type)?medium<2:!types.contains("常规战斗机")))
                throw new IllegalStateException("短线旗舰配装未核实，未出征");
            if(type.matches("航母|装母|轻母")&&(types.contains("常规轰炸机")||types.contains("攻击机")))carriers++;
            else if(type.matches("战列|战巡|航战")&&types.contains("大型主炮"))bb++;
            else if(type.matches("重巡|轻巡")&&(types.contains("中型主炮（重）")||types.contains("中型主炮（轻）")))continue;
            else if(type.equals("驱逐")&&(types.contains("小型主炮")||types.contains("通用鱼雷")||types.contains("反潜装备")))continue;
            else throw new IllegalStateException("第"+(i+1)+"位装备不满足作战要求");
        }
        if(bb+carriers<2||carriers>0&&fighters<1)throw new IllegalStateException("缺少主力或制空装备");
        if(needsEscort(plan.code)&&!antiSub)throw new IllegalStateException("反潜护卫的声纳或反潜装备未核实");
        team.put("verifiedLoadout",confirmed);
    }
}
