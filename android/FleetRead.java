package io.ladylex.assistant;

import android.graphics.Bitmap;
import android.os.SystemClock;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.util.*;
import java.util.regex.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Narrow read-only route through the four formation tabs. No gear changes or ship selection. */
final class FleetRead {
    private static final int[] X={1477,1568,1658,1746};
    private static final Pattern LEVEL=Pattern.compile("(?i)^L[Vv][.·。]?([1-9][0-9]{0,2})(?:[^0-9].*)?$");
    private static final Pattern TYPE=Pattern.compile("^(驱逐|轻巡|重巡|战巡|战列|航母|轻母|装母|潜艇|航战|重炮|补给|导驱|导巡|防驱|导战|炮潜|航巡|防巡|雷巡|大巡|导潜|防战)(?:[(（].*)?$");
    private final Vision vision;
    private final Vision.Device device;
    private Passage expected;
    private KitEvidence evidence;
    private int w,h;
    FleetRead(Vision v,Vision.Device d){vision=v;device=d;}
    static boolean header(JSONObject page)throws Exception{
        DailyPage p=new DailyPage(page);
        return p.plain()&&p.at("编队",296,23)&&p.at("补给",548,23)&&p.at("装备",792,23)&&
               p.at("修理舰船",1706,27)&&!p.has("快速编队|全部入浴|出征准备|全部舰船|选择舰船|更换中|开始出征");
    }
    static JSONObject member(List<Inspection.Line> rows,int pos)throws Exception{
        int center=275+276*pos;
        String name=null,type=null,hp=null;
        int level=0,split=0,prefix=0;
        for(Inspection.Line r:rows){
            if(r.x<center-139||r.x>center+130)continue;
            if(Math.abs(r.y-742)<=13){
                if(name!=null||r.score<.84||r.text.length()>22||r.text.matches(".*[/:★].*"))return null;
                name=r.text;
            }
            if(Math.abs(r.y-680)<=16&&r.x<center-14){
                if(r.text.matches("(?i)l?v[.·。]?")&&r.x<center-62&&r.score>.74)prefix++;
                if(r.text.matches("[1-9][0-9]{0,2}")&&r.x>=center-91&&r.x<=center-51&&r.score>.93){
                    if(split!=0)return null;
                    split=Integer.parseInt(r.text);
                }
                Matcher m=LEVEL.matcher(r.text);
                if(m.matches()&&r.score>.7){
                    if(level!=0)return null;
                    level=Integer.parseInt(m.group(1));
                }
            }
            if(Math.abs(r.y-638)<=16&&r.x<center-14){
                Matcher m=TYPE.matcher(r.text);
                if(m.matches()&&r.score>.74){
                    if(type!=null)return null;
                    type=m.group(1);
                }
            }
            if(Math.abs(r.y-713)<=13&&r.text.matches("[0-9]{1,3}[/／][0-9]{1,3}"))
                hp=hp==null&&r.score>.84?r.text.replace('／','/'):"";
        }
        if(split!=0&&prefix==1&&level==0)level=split;
        else if(prefix>0||split!=0)return null;
        if(name==null||level==0||level>130||type==null)return null;
        return new JSONObject().put("position",pos).put("name",name).put("type",type).put("level",level).put("hp",validHP(hp)?hp:null);
    }
    private JSONObject recover(Bitmap b,List<Inspection.Line> rows,int pos,boolean kit)throws Exception{
        // Re-read only the missing field. A broken star line must not discard a good name or class.
        int center=275+276*pos,dx=(kit?120+280*pos:142+276*pos);
        List<Inspection.Line> labels=new ArrayList<>();
        boolean hasName=false,hasClass=false;
        for(Inspection.Line r:rows){
            if(r.x<center-139||r.x>center+130)continue;
            if(Math.abs(r.y-742)<=13){labels.add(r);hasName=true;}
            if(Math.abs(r.y-638)<=16&&r.x<center-14&&TYPE.matcher(r.text).matches()&&r.score>.74){
                labels.add(r);hasClass=true;
            }
            if(Math.abs(r.y-713)<=13&&r.text.matches("[0-9]{1,3}[/／][0-9]{1,3}"))labels.add(r);
        }
        int top=kit?620:670;
        if(!hasClass){
            String type=vision.strip(b,dx,top-42,dx+87,top-2,.82);
            if(type==null||!TYPE.matcher(type).matches())return null;
            labels.add(label(type,pos,638));
        }
        if(!hasName){
            int nameY=kit?663:736;
            String name=vision.strip(b,dx+4,nameY,dx+251,nameY+41,.86);
            if(name==null)return null;
            labels.add(label(name,pos,742));
        }
        String lv=vision.strip(b,dx,top,dx+119,top+42,.77);
        if(lv==null||!LEVEL.matcher(lv).matches()){
            // Isolate white numerals following Lv., excluding the orange stars.
            JSONObject n=vision.digits(b,dx+48,top,dx+117,top+43,false);
            if(n==null)return null;
            lv="Lv."+n.getString("text");
        }
        labels.add(label(lv,pos,680));
        return member(labels,pos);
    }
    private static Inspection.Line label(String t,int pos,int y)throws Exception{
        return new Inspection.Line(new JSONObject().put("text",t).put("score",.9)
            .put("box",new JSONArray(new int[]{149+276*pos,y,111,28})),1920,1080);
    }
    private JSONObject focused(Bitmap b,int pos)throws Exception{
        // Use only the stat strip. Enlarging it keeps Lv and the stars away from the HP bar.
        int left=141+276*pos;
        List<Inspection.Line> fields=new ArrayList<>();
        int[][] crops={{left,629,left+200,675},{left,674,left+143,711},{left,736,left+265,775}};
        for(int[] box:crops){
            if(!device.live())throw new IllegalStateException("已离开舰队页");
            String label=vision.strip(b,box[0],box[1],box[2],box[3],.81);
            if(label==null)return null;
            fields.add(new Inspection.Line(new JSONObject().put("text",label).put("score",.9)
                .put("box",new JSONArray(new int[]{left+10,box[1]+6,100,26})),1920,1080));
        }
        return member(fields,pos);
    }
    private List<Inspection.Line> alignedKit(JSONObject p)throws Exception{
        List<Inspection.Line> aligned=new ArrayList<>();
        for(Inspection.Line r:Daily.lines(p)){
            if(r.y<569||r.y>693||r.x<100)continue;
            // The equipment tab has shorter cards, with no HP row.
            int pos=Math.max(0,Math.min(5,(int)(r.x-101)/280));
            int offset=r.y<612?56:r.y<657?51:74;
            JSONObject row=new JSONObject().put("text",r.text).put("score",r.score)
                .put("box",new JSONArray(new int[]{(int)r.x+22-pos*4,(int)r.y+offset,8,8}));
            aligned.add(new Inspection.Line(row,1920,1080));
        }
        return aligned;
    }
    // After leaving a detail panel, the tab highlight can still be fading in.
    // Only an unreadable highlight may be sampled again, with no extra gesture.
    static Bitmap kitFrame(Vision.Device d,int w,int h,int expected)throws Exception{
        if(expected<0||expected>3)throw new IllegalStateException("装备页队号无效");
        for(int n=0;n<3&&d.live();n++){
            Bitmap b=d.frame();
            boolean keep=false;
            try{
                if(!d.live()||b.getWidth()!=w||b.getHeight()!=h)
                    throw new IllegalStateException("装备页画面有变化，已停止");
                int tab=active(b,828);
                if(tab==expected){keep=true;return b;}
                if(tab>=0)throw new IllegalStateException("装备页队号有变化，已停止");
                android.util.Log.i("LadyLexStatus","outfit settling="+(n+1));
            }finally{if(!keep)b.recycle();}
            if(n<2&&!RunSafety.waitFor(d::live,370))break;
        }
        throw new IllegalStateException("未确认装备页队号，已停止");
    }
    private JSONObject readyKit(JSONObject team,int pos,boolean supplement)throws Exception{
        Bitmap b=kitFrame(device,w,h,team.getInt("team")-1);
        try{
            JSONObject page=vision.scan(b);
            if(!header(page))throw new IllegalStateException("未确认装备页，未选舰船");
            DailyPage p=new DailyPage(page);
            JSONArray ships=team.getJSONArray("ships");
            int matched=0;
            for(int i=0;i<ships.length();i++){
                JSONObject s=ships.getJSONObject(i);
                int k=s.getInt("position"),x=120+280*k;
                if(p.only(s.getString("name"),x-8,646,x+241,692)!=null)matched++;
                else if(pos==k)throw new IllegalStateException("当前舰名未能核实，未继续");
            }
            if(matched<Math.min(ships.length(),3)||matched<1)throw new IllegalStateException("装备页名单不清");
            JSONObject read=new JSONObject();
            if(supplement){
                List<Inspection.Line> aligned=alignedKit(page);
                for(int i=0;i<6;i++){
                    JSONObject ship=member(aligned,i);
                    if(ship==null)ship=recover(b,aligned,i,true);
                    if(ship!=null)read.put(""+i,ship.put("photo",portrait(b,i,true)));
                }
            }
            return read;
        }finally{b.recycle();}
    }
    private void readOutfit(JSONObject ship)throws Exception{
        JSONArray details=new JSONArray();
        JSONArray prior=expected==null?null:expected.roster.getJSONObject(ship.getInt("position")).getJSONArray("gear");
        for(int n=0;n<(prior==null?2:5);n++){
            if(n>=2&&evidence.matches(prior,details))break;
            if(!device.live())throw new IllegalStateException("离开舰队页");
            Bitmap b=device.frame();
            try{
                if(w!=b.getWidth()||h!=b.getHeight())throw new IllegalStateException("画面尺寸变动");
                JSONObject p=vision.scan(b);
                if(!Outfit.matches(p,ship.getString("name"))){
                    Outfit.diagnostics(p);
                    if(!Outfit.matches(p,null))throw new IllegalStateException("装备详情未核实，已停止");
                    throw new IllegalStateException("装备详情与舰名不一致，已停止");
                }
                details.put(Outfit.observe(p,b,vision));
            }finally{b.recycle();}
        }
        if(prior!=null)ship.put("consistent",evidence.matches(prior,details));
        ship.put("outfit",details);
    }
    private void readKits(JSONObject team)throws Exception{
        int fleet=team.getInt("team");
        device.stage("复核第"+fleet+"队");
        JSONArray ships=team.getJSONArray("ships");
        JSONObject a=readyKit(team,-1,true),b=readyKit(team,-1,true);
        for(int k=0;k<6;k++){
            boolean absent=true;
            for(int j=0;j<ships.length();j++)if(ships.getJSONObject(j).getInt("position")==k)absent=false;
            if(!absent||!a.has(""+k)||!b.has(""+k))continue;
            JSONObject one=a.getJSONObject(""+k),two=b.getJSONObject(""+k);
            if(one.getString("name").equals(two.getString("name"))&&one.getString("type").equals(two.getString("type"))
                    &&one.getInt("level")==two.getInt("level")){
                if(!repeatedHP(one,two))two.remove("hp");
                ships.put(two);
            }
        }
        android.util.Log.i("LadyLexStatus","outfit team="+fleet+" members="+ships.length());
        for(int i=0;i<ships.length();i++){
            JSONObject ship=ships.getJSONObject(i);
            int k=ship.getInt("position");
            device.stage(fleet+"队 "+(k+1)+"号装备");
            readyKit(team,k,false);readyKit(team,k,false);
            tap(249+280*k,402);
            readOutfit(ship);
            tap(67,68);
        }
        readyKit(team,-1,false);readyKit(team,-1,false);
    }
    static int active(Bitmap b){return active(b,332);}
    static int active(Bitmap b,int center){
        long blue=0,n=0;
        int w=b.getWidth(),h=b.getHeight();
        for(int y=22;y<79;y+=3)for(int x=center-79;x<center+79;x+=4){
            blue+=b.getPixel(x*w/1920,y*h/1080)&255;n++;
        }
        if(blue<155*n)return -1;
        int active=-1;
        for(int k=0;k<4;k++){
            long light=0;n=0;
            for(int a=X[k]-21;a<X[k]+21;a+=3)for(int y=136;y<186;y+=3){
                int rgb=b.getPixel(a*w/1920,y*h/1080);
                light+=(rgb&255)+((rgb>>8)&255)+((rgb>>16)&255);n+=3;
            }
            if(light>144*n){
                if(active!=-1)return -1;
                active=k;
            }else if(light>117*n)return -1;
        }
        return active;
    }
    static String portrait(Bitmap b,int pos)throws Exception{return portrait(b,pos,false);}
    static String portrait(Bitmap b,int pos,boolean kit)throws Exception{
        int x=(kit?123+280*pos:150+276*pos)*b.getWidth()/1920,y=269*b.getHeight()/1080,width=250*b.getWidth()/1920;
        Bitmap crop=Bitmap.createBitmap(b,x,y,width,width);
        try{
            Bitmap thumb=Bitmap.createScaledBitmap(crop,156,156,true);
            try(ByteArrayOutputStream buffer=new ByteArrayOutputStream()){
                if(!thumb.compress(Bitmap.CompressFormat.JPEG,88,buffer)||buffer.size()>=33000)return null;
                return "data:image/jpeg;base64,"+Base64.encodeToString(buffer.toByteArray(),Base64.NO_WRAP);
            }finally{if(thumb!=crop)thumb.recycle();}
        }finally{crop.recycle();}
    }
    JSONObject readMember(Bitmap frame,List<Inspection.Line> rows,int pos)throws Exception{
        JSONObject ship=member(rows,pos);
        if(ship==null)ship=recover(frame,rows,pos,false);
        return ship==null?focused(frame,pos):ship;
    }
    // Never repeat the gesture. Wait through at most two blank tab animations
    // and still require the same pair of fully verified team pages afterwards.
    static boolean waitForTransition(JSONObject page,int target,int active,int retries)throws Exception{
        if(target<0||target>=4||active!=-1||retries<0||retries>=2)return false;
        DailyPage p=new DailyPage(page);
        return p.plain()&&!p.has("快速编队|全部入浴|出征准备|全部舰船|选择舰船|更换中|开始出征|连接|异常|操作失败|继续|演习|确定|取消");
    }
    private JSONObject take(int target,boolean photos)throws Exception{
        for(int retry=0;;retry++){
            JSONObject snapshot=readTab(target,photos,retry);
            if(snapshot!=null)return snapshot;
            if(!RunSafety.waitFor(device::live,480))throw new IllegalStateException("编队页已中断");
        }
    }
    private JSONObject readTab(int target,boolean photos,int retries)throws Exception{
        if(!device.live())throw new IllegalStateException("离开游戏，停止识别舰队");
        Bitmap b=device.frame();
        try{
            if(w==0){w=b.getWidth();h=b.getHeight();}
            if(w!=b.getWidth()||h!=b.getHeight())throw new IllegalStateException("编队页尺寸有变化");
            JSONObject page=vision.scan(b);
            int tab=active(b);
            List<Inspection.Line> rows=Daily.lines(page);
            if(!header(page)||tab<0||target>=0&&tab!=target){
                android.util.Log.i("LadyLexStatus","formation header="+header(page)+" active="+tab);
                if(waitForTransition(page,target,tab,retries))return null;
                throw new IllegalStateException("未确认当前编队标签，未切队");
            }
            JSONArray ships=new JSONArray();
            for(int i=0;i<6;i++){
                JSONObject ship=readMember(b,rows,i);
                if(ship==null)android.util.Log.i("LadyLexStatus","formation missing "+(i+1));
                if(ship!=null){
                    if(photos)ship.put("photo",portrait(b,i));
                    ships.put(ship);
                }
            }
            if(!device.live())throw new IllegalStateException("前台已变化");
            return new JSONObject().put("kind","team").put("team",tab+1).put("ships",ships);
        }finally{b.recycle();}
    }
    static void supplement(JSONObject team,JSONObject newRead)throws Exception{
        if(team.getInt("team")!=newRead.getInt("team"))throw new IllegalStateException("舰队号改变，未补写");
        JSONArray stored=team.getJSONArray("ships"),later=newRead.getJSONArray("ships");
        JSONObject[] merged=new JSONObject[6];
        for(int j=0;j<stored.length();j++){
            JSONObject ship=stored.getJSONObject(j);
            merged[ship.getInt("position")]=ship;
        }
        boolean[] seen=new boolean[6];
        for(int i=0;i<later.length();i++){
            JSONObject extra=later.getJSONObject(i);
            int k=extra.getInt("position");
            if(k<0||k>=seen.length||seen[k])throw new IllegalStateException("复核舰位重复或无效");
            seen[k]=true;
            if(merged[k]==null){merged[k]=extra;continue;}
            for(String field:new String[]{"name","level","type"})if(!extra.get(field).equals(merged[k].get(field)))
                throw new IllegalStateException("队员信息变动，请重新识别");
            // A later verified pair supersedes the pre-equipment snapshot.
            // An unreadable second visit must not retain an old full gauge.
            if(extra.has("hp"))merged[k].put("hp",extra.getString("hp"));
            else merged[k].remove("hp");
            if(extra.has("photo"))merged[k].put("photo",extra.getString("photo"));
        }
        JSONArray all=new JSONArray();
        for(int k=0;k<merged.length;k++)if(merged[k]!=null){
            if(!seen[k])merged[k].remove("hp");
            all.put(merged[k]);
        }
        team.put("ships",all);
    }
    private static boolean validHP(String hp){
        if(hp==null||!hp.matches("(?:0|[1-9][0-9]{0,2})/[1-9][0-9]{0,2}"))return false;
        String[] fields=hp.split("/");
        return Integer.parseInt(fields[0])<=Integer.parseInt(fields[1]);
    }
    static boolean repeatedHP(JSONObject a,JSONObject b){
        String older=a.optString("hp","").replace('／','/'),newer=b.optString("hp","").replace('／','/');
        return validHP(newer)&&newer.equals(older);
    }
    private static boolean consistent(JSONObject a,JSONObject b)throws Exception{
        if(a.getInt("team")!=b.getInt("team"))throw new IllegalStateException("舰队号变化，已停止");
        JSONArray first=a.getJSONArray("ships"),again=b.getJSONArray("ships");
        if(first.length()!=again.length())throw new IllegalStateException("编队尚未稳定，未更新");
        for(int n=0;n<again.length();n++)for(String field:new String[]{"name","type","position","level"})
            if(!first.getJSONObject(n).get(field).equals(again.getJSONObject(n).get(field)))
                throw new IllegalStateException("两次编队识别不一致");
        for(int n=0;n<again.length();n++)if(!repeatedHP(first.getJSONObject(n),again.getJSONObject(n)))return false;
        return true;
    }
    private JSONObject pair(int index)throws Exception{
        JSONObject a=take(index,false),b=take(a.getInt("team")-1,true);
        if(!consistent(a,b)&&expected!=null&&b.getInt("team")==expected.fleet){
            a=b;b=take(a.getInt("team")-1,true);
            consistent(a,b);
        }
        JSONArray first=a.getJSONArray("ships"),again=b.getJSONArray("ships");
        for(int i=0;i<again.length();i++)
            if(!repeatedHP(first.getJSONObject(i),again.getJSONObject(i)))again.getJSONObject(i).remove("hp");
        android.util.Log.i("LadyLexStatus","formation "+b.getInt("team")+" count="+again.length());
        return b;
    }
    private void tap(int x,int y)throws Exception{
        int u=Math.round(x*w/1920f),v=Math.round(y*h/1080f);
        if(!device.live()||!device.move(u,v,u,v,0))throw new IllegalStateException("停止切换编队");
        SystemClock.sleep(1390);
    }
    private int viewedFleet(int tab)throws Exception{
        Bitmap b=device.frame();
        try{
            if(w!=b.getWidth()||h!=b.getHeight()||!header(vision.scan(b)))return -1;
            return active(b,tab);
        }finally{b.recycle();}
    }
    // The equipment and formation tabs remember their selected fleet independently.
    private void selectOnTab(int tab,int index)throws Exception{
        int a=viewedFleet(tab);
        if(a<0||a!=viewedFleet(tab))throw new IllegalStateException("舰队标签不稳定，未切队");
        if(a!=index){
            device.stage("切到第"+(index+1)+"队");
            tap(X[index],158);
        }
    }
    JSONObject inspectTeam(int fleet,Passage plan,KitEvidence catalog)throws Exception{
        return inspectTeam(fleet,plan,catalog,null);
    }
    JSONObject inspectedThird()throws Exception{return pair(2);}
    JSONObject supplyTeam(int number)throws Exception{
        if(number<1||number>4)throw new IllegalArgumentException("补给队号不符");
        device.stage("核对第"+number+"队");
        JSONObject team=pair(-1);
        if(team.getInt("team")!=number){
            tap(X[number-1],158);
            team=pair(number-1);
        }
        tap(61,57);
        return team;
    }
    JSONObject inspectTeam(int fleet,Passage plan,KitEvidence catalog,Regroup changes)throws Exception{
        expected=plan;evidence=catalog;
        if(fleet<1||fleet>4)throw new IllegalArgumentException();
        device.stage("核对第"+fleet+"队");
        JSONObject team=pair(-1);
        if(team.getInt("team")!=fleet){
            tap(X[fleet-1],158);
            team=pair(fleet-1);
        }
        if(changes!=null){
            if(fleet!=3||changes.target!=plan)throw new IllegalArgumentException("只支持核实第三队");
            changes.next(team);
            for(int other:new int[]{0,1,3}){
                device.stage("保护第"+(other+1)+"队");
                tap(X[other],158);
                changes.exclude(pair(other));
            }
            tap(X[2],158);
            team=changes.apply(pair(2),this,vision,device);
            changes.verifiedRoster(team);
        }
        tap(837,46);
        selectOnTab(828,fleet-1);
        readKits(team);
        tap(332,46);
        selectOnTab(332,fleet-1);
        JSONObject latest=pair(fleet-1);
        if(latest.getJSONArray("ships").length()!=6)throw new IllegalStateException("未复核全部六名成员，停止出击");
        supplement(team,latest);
        tap(61,57);
        return team;
    }
    void run(JSONArray pages)throws Exception{
        device.stage("核对队号");
        JSONObject first=pair(-1);
        int initial=first.getInt("team")-1;
        pages.put(first);
        for(int n=1;n<=4;n++){
            int to=(initial+n)%4;
            device.stage("读取第"+(to+1)+"队");
            tap(X[to],158);
            JSONObject page=pair(to);
            if(n!=4)pages.put(page);else supplement(first,page);
        }
        device.stage("装备页核对");
        tap(837,46);
        selectOnTab(828,initial);
        for(int n=0;n<4;n++){
            if(n>0)tap(X[(n+initial)%4],158);
            readKits(pages.getJSONObject(n));
        }
        tap(X[initial],158);
        readyKit(first,-1,false);readyKit(first,-1,false);
        tap(332,46);
        selectOnTab(332,initial);
        supplement(first,pair(initial));
        tap(61,57);
    }
}
