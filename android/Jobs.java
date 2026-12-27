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
        Job(String k,String name,JSONObject json){kind=k;entry=name;pipe=json;}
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
    static List<Job> compile(Context context,JSONObject plan)throws Exception{
        if(plan.length()!=(plan.has("fastBudget")?3:2)||!Boolean.FALSE.equals(plan.get("exitGame")))throw new IllegalArgumentException("联动版完成后仅停止任务");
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
        if(plan.has("fastBudget")&&(!selected.containsKey("decisive")||!(plan.get("fastBudget") instanceof Integer)
            ||plan.getInt("fastBudget")<0||plan.getInt("fastBudget")>12))throw new IllegalArgumentException("决战快修上限无效");
        boolean finish=selected.containsKey("repair")&&selected.containsKey("claim");
        for(String k:ORDER){
            if(!selected.containsKey(k)||(finish&&k.equals("repair")))continue;
            JSONObject row=selected.get(k);
            JSONObject ref=all.getJSONObject(finish&&k.equals("claim")?"finish":k);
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
            result.add(new Job(k,ref.getString("entry"),pipe));
        }
        return result;
    }
}
