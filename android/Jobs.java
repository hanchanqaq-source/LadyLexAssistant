package io.ladylex.assistant;

import android.content.Context;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Compile checked parameters into the fixed, bundled task definitions. */
public final class Jobs {
    static final String[] ORDER={"expedition","exercise","battle","build","map","decisive","repair","claim"};
    public static final class Job {
        final String kind,entry;
        final JSONObject pipe;
        final int buildCount,buildReserve;
        Job(String k,String name,JSONObject json){this(k,name,json,0,1);}
        Job(String k,String name,JSONObject json,int count,int reserve){
            kind=k;entry=name;pipe=json;buildCount=count;buildReserve=reserve;
        }
        boolean allowsBuild(int stock){
            return kind.equals("build")&&buildCount>=1&&buildCount<=4&&buildReserve>=1&&stock-buildCount>=buildReserve;
        }
    }
    private static void patch(JSONObject base,JSONObject diff)throws Exception{
        Iterator<String> it=diff.keys();
        while(it.hasNext()){
            String k=it.next();
            if(diff.isNull(k))base.remove(k);
            else if(base.optJSONObject(k)!=null&&diff.optJSONObject(k)!=null)patch(base.getJSONObject(k),diff.getJSONObject(k));
            else base.put(k,diff.get(k));
        }
    }
    static int sessionMinutes(JSONObject plan)throws Exception{
        if(!plan.has("sessionMinutes"))return 45;
        Object v=plan.get("sessionMinutes");
        if(Integer.valueOf(45).equals(v)||Integer.valueOf(120).equals(v)||Integer.valueOf(240).equals(v)||Integer.valueOf(480).equals(v))return (Integer)v;
        throw new IllegalArgumentException("本轮执行时限无效");
    }
    static List<Job> compile(Context context,JSONObject plan)throws Exception{
        if(plan.has("sessionMinutes")){
            sessionMinutes(plan);
            JSONObject normal=new JSONObject(plan.toString());normal.remove("sessionMinutes");
            return compile(context,normal);
        }
        if(plan.has("collect")){
            CollectionsStep.kinds(plan);
            JSONObject normal=new JSONObject(plan.toString());normal.remove("collect");
            if(normal.length()==2&&normal.getJSONArray("items").length()==0)return Collections.emptyList();
            return compile(context,normal);
        }
        if(plan.has("rotation")){
            if(plan.length()!=3||!Boolean.FALSE.equals(plan.get("exitGame"))||plan.getJSONArray("items").length()!=1)
                throw new IllegalArgumentException("仅限常规图单独轮换");
            JSONObject item=plan.getJSONArray("items").getJSONObject(0),r=plan.getJSONObject("rotation");
            Object start=r.get("startAt"),until=r.get("until");
            if(r.length()!=3||!(start instanceof Long||start instanceof Integer)||!(until instanceof Long||until instanceof Integer)
                    ||r.getLong("startAt")<0||r.getLong("startAt")>=r.getLong("until")||r.getLong("until")>8000000000000L)
                throw new IllegalArgumentException("轮换时间无效");
            JSONArray teams=r.getJSONArray("fleets");
            if(!"map".equals(item.get("kind"))||item.getInt("nodes")<2||item.getString("code").startsWith("1-")
                ||"5-5".equals(item.getString("code"))||teams.length()<1||teams.length()>4||item.getInt("fleet")!=teams.getInt(0))
                throw new IllegalArgumentException("请核对海域与队伍");
            Set<Integer> selected=new HashSet<>();
            for(int i=0;i<teams.length();i++){
                if(!(teams.get(i) instanceof Integer)||teams.getInt(i)<1||teams.getInt(i)>4||!selected.add(teams.getInt(i)))
                    throw new IllegalArgumentException("轮换队伍无效");
            }
            JSONObject normal=new JSONObject(plan.toString());normal.remove("rotation");
            compile(context,normal); // validate exact field names and types before expanding
            List<Job> result=new ArrayList<>();
            Map<Integer,Job> cache=new HashMap<>();
            JSONObject row=normal.getJSONArray("items").getJSONObject(0);row.put("count",1);
            for(int i=0;i<item.getInt("count");i++){
                int fleet=teams.getInt(i%teams.length());
                row.put("fleet",fleet);
                if(!cache.containsKey(fleet))cache.put(fleet,compile(context,normal).get(0));
                result.add(cache.get(fleet));
            }
            return result;
        }
        int keys=2+(plan.has("fastBudget")?1:0)+(plan.has("buildReserve")?1:0);
        if(plan.length()!=keys||!Boolean.FALSE.equals(plan.get("exitGame")))throw new IllegalArgumentException("联动版完成后仅停止任务");
        JSONArray items=plan.getJSONArray("items");
        if(items.length()>8||items.length()==0)throw new IllegalArgumentException("请选择本轮项目");
        JSONObject all=new JSONObject(Vision.read(context.getAssets().open("lady/jobs.json")));
        Map<String,JSONObject> selected=new HashMap<>();
        for(int i=0;i<items.length();i++){
            JSONObject row=items.getJSONObject(i);String k=row.getString("kind");
            if(!Arrays.asList(ORDER).contains(k)||selected.put(k,row)!=null||all.getJSONObject(k).getJSONObject("options").length()+1!=row.length())
                throw new IllegalArgumentException("未知或重复的任务");
        }
        List<Job> result=new ArrayList<>();
        if(plan.has("buildReserve")&&(!selected.containsKey("build")||!(plan.get("buildReserve") instanceof Integer)
            ||plan.getInt("buildReserve")<1||plan.getInt("buildReserve")>9999999))throw new IllegalArgumentException("舰船蓝图保留数量无效");
        if(plan.has("fastBudget")&&(!selected.containsKey("decisive")||!(plan.get("fastBudget") instanceof Integer)
            ||plan.getInt("fastBudget")<0||plan.getInt("fastBudget")>12))throw new IllegalArgumentException("决战快修上限无效");
        for(String k:ORDER){
            if(!selected.containsKey(k))continue;
            JSONObject row=selected.get(k);
            JSONObject ref=all.getJSONObject(k);
            JSONObject pipe=ref.getJSONObject("pipeline"),options=ref.getJSONObject("options");
            Iterator<String> fields=options.keys();
            while(fields.hasNext()){
                String key=fields.next();
                Object v=row.get(key);
                boolean numeric=key.equals("count")||key.equals("nodes")||key.equals("fleet");
                boolean bool=key.equals("hard")||key.equals("kearsarge")||key.equals("detour");
                if(numeric?!(v instanceof Integer):bool?!(v instanceof Boolean):!(v instanceof String))throw new IllegalArgumentException("配置值无效");
                patch(pipe,options.getJSONObject(key).getJSONObject(String.valueOf(v)));
            }
            if(k.equals("build"))result.add(new Job(k,ref.getString("entry"),pipe,row.getInt("count"),plan.optInt("buildReserve",1)));
            else result.add(new Job(k,ref.getString("entry"),pipe));
        }
        return result;
    }
}
