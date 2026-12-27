package io.ladylex.assistant;

import android.content.Context;
import android.graphics.Bitmap;
import android.os.SystemClock;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** No general-purpose taps. The only two opt-in targets are free sign-in and all mail attachments. */
final class CollectionsStep {
    interface Receipt { void completed(String kind); }
    static final class Choice {
        final String op;
        final int x,y;
        Choice(String op,int x,int y){this.op=op;this.x=x;this.y=y;}
        boolean same(Choice b){return op.equals(b.op)&&x==b.x&&y==b.y;}
    }
    private static final Choice STOP=new Choice("stop",0,0),DONE=new Choice("done",0,0);
    final JSONObject rules;
    CollectionsStep(Context c)throws Exception{rules=new JSONObject(Vision.read(c.getAssets().open("pages.json")));}
    static List<String> kinds(JSONObject plan)throws Exception{
        List<String> result=new ArrayList<>();
        if(!plan.has("collect"))return result;
        String list=plan.getJSONArray("collect").toString();
        if(plan.has("rotation")||!Boolean.FALSE.equals(plan.get("exitGame"))||
            !("[\"sign\"]".equals(list)||"[\"mail\"]".equals(list)||"[\"sign\",\"mail\"]".equals(list)))
            throw new IllegalArgumentException("签到或邮件选项无效");
        if(list.contains("\"sign\""))result.add("sign");
        if(list.contains("\"mail\""))result.add("mail");
        return result;
    }
    private static boolean matches(String text,JSONArray values,boolean substring)throws Exception{
        for(int i=0;i<values.length();i++){
            String value=values.getString(i);
            if(substring?text.contains(value):text.equals(value))return true;
        }
        return false;
    }
    private static boolean inside(JSONObject r,int width,int height,double left,double top,double right,double bottom)throws Exception{
        JSONArray b=r.getJSONArray("box");
        double x=b.getInt(0)+b.getInt(2)/2.0,y=b.getInt(1)+b.getInt(3)/2.0;
        return x>left*width&&x<right*width&&y>top*height&&y<bottom*height;
    }
    private Choice signGrid(JSONObject spec,JSONArray lines,String phase,int width,int height)throws Exception{
        JSONArray days=spec.getJSONArray("days");
        int found=0;
        boolean header=false,won=false,blocked=false;
        java.util.Set<String> items=new java.util.HashSet<>();
        Choice button=STOP;
        for(int i=0;i<lines.length();i++){
            JSONObject r=lines.getJSONObject(i);
            String text=r.getString("text");
            blocked|=matches(text,spec.getJSONArray("gridBlock"),true);
            if(matches(text,spec.getJSONArray("gridButton"),false)){
                if(button!=STOP||r.getDouble("score")<.92||!inside(r,width,height,.45,.61,.55,.76))return STOP;
                JSONArray b=r.getJSONArray("box");
                int x=b.getInt(0),y=b.getInt(1),w=b.getInt(2),h=b.getInt(3);
                if(x<0||y<0||w<12||h<9||x+w>width||y+h>height)return STOP;
                button=new Choice("take",x+w/2,y+h/2);
            }
            if(r.getDouble("score")<.92)continue;
            header|="每日签到".equals(text)&&inside(r,width,height,.08,.23,.25,.36);
            won|="获得".equals(text)&&inside(r,width,height,.25,.21,.42,.34);
            if(matches(text,spec.getJSONArray("rewardItems"),false)&&inside(r,width,height,.28,.35,.73,.55))items.add(text);
            for(int j=0;j<7;j++)if(days.getString(j).equals(text)){
                double x=j<6?.175+j*.094:.782;
                if(inside(r,width,height,x-.04,.34,x+.04,.46))found|=1<<j;
            }
        }
        if(!header||phase.equals("back"))return STOP;
        if(phase.equals("take"))return won&&items.size()>=2?DONE:STOP;
        return !blocked&&found==127?button:STOP;
    }
    Choice decide(String kind,String phase,JSONObject frame)throws Exception{
        JSONObject spec=rules.getJSONObject(kind);
        final int width=frame.getInt("width"),height=frame.getInt("height");
        JSONArray lines=frame.getJSONArray("lines");
        boolean port=false,title=false,pending=false,done=false,receipt=false,grid=false;
        for(int i=0;i<lines.length();i++){
            JSONObject r=lines.getJSONObject(i);String text=r.getString("text");
            if(matches(text,rules.getJSONArray("stop"),true))return STOP;
            grid|=kind.equals("sign")&&matches(text,spec.getJSONArray("gridButton"),false);
            if(r.getDouble("score")<.92)continue;
            title|=matches(text,spec.getJSONArray("title"),false);
            pending|=matches(text,spec.getJSONArray("pending"),false);
            done|=matches(text,spec.getJSONArray("done"),false);
            receipt|=matches(text,spec.getJSONArray("receipt"),false);
            JSONArray box=r.getJSONArray("box");
            port|=text.equals("出征")&&box.getInt(0)>.86*width&&box.getInt(1)>.82*height;
        }
        if(grid)return signGrid(spec,lines,phase,width,height);
        String op,which;
        if(phase.equals("back")){
            if(!kind.equals("sign")||!title||!done||pending)return STOP;
            which=op="back";
        }else if((phase.equals("take")&&receipt)||(title&&done&&!pending))return DONE;
        else if(phase.equals("take"))return STOP;
        else if(title&&pending&&!done)which=op="take";
        else if(phase.equals("start")&&port){which="entry";op="enter";}
        else return STOP;
        Choice candidate=STOP;
        for(int i=0;i<lines.length();i++){
            JSONObject r=lines.getJSONObject(i);
            if(!matches(r.getString("text"),spec.getJSONArray(which),false))continue;
            if(candidate!=STOP||r.getDouble("score")<.92)return STOP;
            JSONArray box=r.getJSONArray("box");
            int x=box.getInt(0),y=box.getInt(1),w=box.getInt(2),h=box.getInt(3);
            if(x<0||y<0||w<12||h<9||x+w>width||y+h>height)return STOP;
            candidate=new Choice(op,x+w/2,y+h/2);
        }
        return candidate;
    }
    private JSONObject read(Vision vision,Vision.Device device)throws Exception{
        if(!device.live())throw new IllegalStateException("已离开游戏");
        Bitmap b=device.frame();
        try{
            if(b.getWidth()<1000||b.getHeight()<640||Math.abs((double)b.getWidth()/b.getHeight()-16.0/9)>.018)
                throw new IllegalStateException("请使用完整的 16∶9 横屏");
            JSONObject out=vision.scan(b);
            if(!device.live())throw new IllegalStateException("画面已切换");
            return out;
        }finally{b.recycle();}
    }
    private void tap(Vision v,Vision.Device d,Choice choice,String kind,String phase,JSONObject before)throws Exception{
        SystemClock.sleep(420);
        JSONObject after=read(v,d);
        if(before.getInt("width")!=after.getInt("width")||before.getInt("height")!=after.getInt("height")||
            !choice.same(decide(kind,phase,after))||!d.live()||!d.move(choice.x,choice.y,choice.x,choice.y,0))
            throw new IllegalStateException("两次画面不同或点按失败，已停止");
        SystemClock.sleep(1100);
    }
    void run(List<String> kinds,Vision v,Vision.Device d,Receipt receipt)throws Exception{
        for(int i=0;i<kinds.size();i++){
            String kind=kinds.get(i),phase="start";
            d.stage(kind.equals("mail")?"检查邮件":"检查签到");
            for(int n=0;n<3;n++){
                JSONObject frame=read(v,d);
                Choice choice=decide(kind,phase,frame);
                if(choice==DONE){
                    receipt.completed(kind);
                    if(i+1<kinds.size()){
                        Choice back=decide(kind,"back",frame);
                        if(back!=STOP)tap(v,d,back,kind,"back",frame);
                    }
                    break;
                }
                if(choice==STOP||n==2)throw new IllegalStateException("未识别到明确的领取状态或唯一按钮，请核对页面");
                tap(v,d,choice,kind,phase,frame);
                phase=choice.op;
            }
        }
    }
}
