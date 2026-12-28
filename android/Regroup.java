package io.ladylex.assistant;

import android.graphics.Bitmap;
import java.util.*;
import org.json.*;

/** Only replace occupied positions in fleet three. A partial change can be checked again. */
final class Regroup {
    private static final String[] TYPES={"战巡","航母","战列","航母","驱逐","战列"};
    final Passage target;
    final JSONArray before;
    private final JSONArray relieved=new JSONArray();
    static JSONObject resting(JSONObject a,JSONObject b)throws Exception{
        if(!same(a,b)||a.getInt("position")!=b.getInt("position")||!FleetRead.repeatedHP(a,b))return null;
        String hp=a.getString("hp").replace('／','/');
        String[] row=hp.split("/");
        if(row[0].equals(row[1])||Integer.parseInt(row[1])>300)return null;
        return new JSONObject().put("position",a.getInt("position")).put("name",a.getString("name"))
            .put("level",a.getInt("level")).put("type",a.getString("type")).put("hp",hp);
    }
    Regroup(JSONObject raw)throws Exception{
        JSONObject plan=new JSONObject(raw.toString());
        before=plan.getJSONArray("before");plan.remove("before");
        target=new Passage(plan);
        if(target.fleet!=3||before.length()!=6||!target.code.matches("2-5|2-6|7-4|7-5"))throw new IllegalArgumentException("仅支持指定海域和第三队");
        boolean rotate=target.code.equals("2-5"),shortcut=target.northShortcut();
        Set<String> reserved=new HashSet<>();
        int changes=0,carriers=0;
        if(rotate)for(int i=0;i<6;i++)if("航母".equals(before.getJSONObject(i).getString("type")))carriers++;
        for(int i=0;i<6;i++){
            JSONObject a=before.getJSONObject(i),b=target.roster.getJSONObject(i);
            String old=Passage.normalize(a.getString("name")),next=Passage.normalize(b.getString("name"));
            boolean lead=rotate&&carriers>=2&&i==0&&"重巡".equals(a.getString("type"))&&"战巡".equals(b.getString("type"))&&
              b.getInt("level")>=85&&b.getJSONArray("gear").length()==4;
            boolean mixed=rotate&&carriers==3&&i>0&&"航母".equals(a.getString("type"))&&"战列".equals(b.getString("type"))&&
              b.getInt("level")>=75&&b.getJSONArray("gear").length()>=3&&b.getJSONArray("gear").toString().contains("穿甲弹");
            boolean north=shortcut&&(i==0?a.getString("type").matches("战巡|重巡|轻母|装母"):TYPES[i].equals(a.getString("type")));
            if(shortcut&&!north)throw new IllegalArgumentException("短线需先核对第三队，没有更换");
            if(a.length()!=3||!(a.get("level") instanceof Integer)||a.getInt("level")<1||a.getInt("level")>120||
               !a.getString("name").matches("[\\p{L}0-9（）().· /-]{1,35}")||!a.getString("type").matches("[一-龥]{2,4}")||
               (!north&&!lead&&!mixed&&!(rotate?a.getString("type"):TYPES[i]).equals(b.getString("type")))||b.getInt("level")<(target.code.startsWith("7-")?75:30)||
               !reserved.add(old)||!old.equals(next)&&!reserved.add(next)||old.equals(next)&&!same(a,b))
                throw new IllegalArgumentException("编队变更目标不明确");
            if(!old.equals(next))changes++;
        }
        if(changes==0||(rotate||shortcut)&&changes!=1)throw new IllegalArgumentException("请核对需要轮换的成员");
    }
    private static boolean same(JSONObject a,JSONObject b)throws Exception{
        return Passage.normalize(a.getString("name")).equals(Passage.normalize(b.getString("name")))&&
          a.getInt("level")==b.getInt("level")&&a.getString("type").equals(b.getString("type"));
    }
    int next(JSONObject current)throws Exception{
        JSONArray list=current.getJSONArray("ships");
        if(current.getInt("team")!=3||list.length()!=6)throw new IllegalStateException("第三队成员不全，未更换");
        int first=-1;
        for(int j=0;j<6;j++){
            JSONObject actual=list.getJSONObject(j);
            if(actual.getInt("position")!=j)throw new IllegalStateException("队内顺序不明，未更换");
            if(same(actual,target.roster.getJSONObject(j)))continue;
            if(!same(actual,before.getJSONObject(j)))throw new IllegalStateException("舰队有其他变更，已停止");
            if(first<0)first=j;
        }
        return first;
    }
    // Freeze a separate copy before opening the first equipment detail.
    // A failed read must never certify old equipment for a newly changed roster.
    private JSONObject rosterSnapshot,reading;
    void verifiedRoster(JSONObject team)throws Exception{
        if(next(team)!=-1)throw new IllegalStateException("名单尚未核对");
        JSONObject saved=new JSONObject(team.toString());
        saved.remove("verifiedLoadout");
        JSONArray slots=saved.getJSONArray("ships");
        for(int i=0;i<slots.length();i++){
            JSONObject item=slots.getJSONObject(i);
            item.remove("outfit");item.remove("consistent");
        }
        if(relieved.length()>0)saved.put("resting",new JSONArray(relieved.toString()));
        rosterSnapshot=saved;reading=team;
    }
    JSONObject partial()throws Exception{
        if(rosterSnapshot==null)return null;
        int count=0;
        JSONArray ships=reading.getJSONArray("ships");
        for(int i=0;i<ships.length();i++){
            JSONArray detail=ships.getJSONObject(i).optJSONArray("outfit");
            if(detail!=null&&detail.length()>=2)count++;
        }
        return new JSONObject(rosterSnapshot.toString()).put("kind","team").put("preflight",target.code)
            .put("rosterOnly",true).put("regroup",true)
            .put("review","第三队名单已核实，装备读取 "+count+"/6 后中断，尚未完成最终核对");
    }
    String run(android.content.Context context,Vision vision,Vision.Device device,Inspection nav,JSONArray pages)throws Exception{
        if(context.getSharedPreferences("sea-in-progress",0).contains("state"))throw new IllegalStateException("战斗未结束，禁止换舰");
        KitEvidence kits=new KitEvidence(context);
        nav.bind(vision,device);
        nav.awaitHome(vision,device);
        nav.enterLineup(vision,device);
        JSONObject team;
        try{
            team=new FleetRead(vision,device).inspectTeam(3,target,kits,this);
            nav.atHome();
        }catch(Exception failure){
            JSONObject saved=partial();
            if(saved!=null)pages.put(saved);
            throw failure;
        }
        String note="第三队换舰完成，实装已核实";
        try{kits.requireReady(target,team);}
        catch(IllegalStateException e){note="第三队已调整，"+e.getMessage();}
        team.put("preflight",target.code).put("review",note).put("regroup",true);
        if(relieved.length()>0)team.put("resting",relieved);
        pages.put(team);
        return note;
    }
    void exclude(JSONObject other)throws Exception{
        JSONArray list=other.getJSONArray("ships");
        if(other.getInt("team")==3||list.length()!=6)throw new IllegalStateException("其他队成员不清，没有换舰");
        for(int j=0;j<6;j++){
            String name=Passage.normalize(list.getJSONObject(j).getString("name"));
            for(int k=0;k<6;k++)if(name.equals(Passage.normalize(target.roster.getJSONObject(k).getString("name"))))
                throw new IllegalStateException("目标成员已在其他队，已保护原队伍");
        }
    }
    static void tap(Vision.Device d,int w,int h,int x,int y,int wait){
        int u=Math.round(x*w/1920f),v=Math.round(y*h/1080f);
        if(!d.live()||!d.move(u,v,u,v,0)||!RunSafety.waitFor(d::live,wait))
            throw new IllegalStateException("换舰中止，没有重复点击");
    }
    JSONObject apply(JSONObject team,FleetRead read,Vision v,Vision.Device d)throws Exception{
        int last=-1;
        for(int n=0;n<=6;n++){
            int j=next(team);
            if(j<0)return team;
            if(j<=last||n==6)throw new IllegalStateException("未核实换舰结果，未重复操作");
            d.stage("调整第"+(j+1)+"位");
            JSONObject again=read.inspectedThird();
            if(next(again)!=j)throw new IllegalStateException("编队发生变化");
            JSONObject injured=resting(team.getJSONArray("ships").getJSONObject(j),again.getJSONArray("ships").getJSONObject(j));
            Bitmap frame=d.frame();
            int w=frame.getWidth(),h=frame.getHeight();
            try{
                JSONObject snapshot=v.scan(frame);
                if(!FleetRead.header(snapshot)||FleetRead.active(frame)!=2)
                    throw new IllegalStateException("未确认第三队，未选择舰船");
                JSONObject prior=read.readMember(frame,Daily.lines(snapshot),j);
                if(prior==null||!same(prior,before.getJSONObject(j)))throw new IllegalStateException("原成员未确认");
            }finally{frame.recycle();}
            tap(d,w,h,259+276*j,418,1670);
            select(v,d,w,h,target.roster.getJSONObject(j));
            last=j;
            team=read.inspectedThird();
            if(injured!=null&&same(team.getJSONArray("ships").getJSONObject(j),target.roster.getJSONObject(j)))
                relieved.put(injured);
        }
        throw new IllegalStateException("换舰次数已达上限");
    }
    private static String value(JSONObject card,String key)throws Exception{
        JSONObject cell=card.optJSONObject(key);
        return cell==null||cell.optDouble("score",0)<.86?"":Chart.normalize(cell.getString("text"));
    }
    static boolean reference(JSONObject card,JSONObject ship)throws Exception{
        if(card==null||!"main".equals(card.optString("lock"))||card.has("activity"))return false;
        for(String field:new String[]{"name","level","type"})if(!agrees(field,value(card,field),ship))return false;
        return true;
    }
    private static boolean agrees(String key,String text,JSONObject ship)throws Exception{
        if(key.equals("name"))return Passage.normalize(text).equals(Passage.normalize(ship.getString("name")));
        if(key.equals("level"))return text.toUpperCase(Locale.ROOT).matches("LV[.]?"+ship.getInt("level")+"[★☆*✪✰]{0,8}");
        String wanted=ship.getString("type");
        return text.equals(wanted)||text.startsWith(wanted+"(")&&text.endsWith(")");
    }
    // Fuse the separate card sheet with its own three lines in the full view. A conflicting
    // high-confidence field always vetoes the candidate. Do not borrow a neighbor's label.
    static boolean confirmCard(DailyPage page,JSONObject card,JSONObject ship,int n)throws Exception{
        return confirmCard(page,card,ship,n,"","");
    }
    static boolean confirmCard(DailyPage page,JSONObject card,JSONObject ship,int n,String hull,String rank)throws Exception{
        return card!=null&&!card.has("activity")&&identity(page,card,ship,n,hull,rank);
    }
    // A status is only a veto. Bind it to the selected main ship on this
    // page using the same name, level and type checks as an ordinary card.
    static String occupied(DailyPage p,JSONObject ship)throws Exception{
        JSONArray cards=p.page.optJSONArray("cards");
        if(cards==null||cards.length()!=7&&cards.length()!=14)return null;
        String found=null;
        for(int i=0;i<cards.length();i++){
            JSONObject card=cards.optJSONObject(i);
            if(card==null||!card.has("activity")||!identity(p,card,ship,i,"",""))continue;
            String status=card.optString("activity");
            if(found!=null||!status.matches("修理中|入浴中|远征中|出征中"))return null;
            found=status;
        }
        return found;
    }
    private static boolean identity(DailyPage page,JSONObject card,JSONObject ship,int n,String hull,String rank)throws Exception{
        if(!"main".equals(card.optString("lock"))||n<0||n>=14)return false;
        int left=86+(int)Math.round(n%7*211.9),dy=n/7*432;
        int name=0,level=0,type=0;
        for(Inspection.Line r:page.rows){
            if(r.x<left-9||r.x>left+178||r.score<.86)continue;
            double y=r.y-dy;
            String field;
            if(y>=509&&y<550){field="name";name++;}
            else if(y>=468&&y<499&&r.x<left+63){field="level";level++;}
            else if(y>=430&&y<468&&r.x<left+63){field="type";type++;}
            else continue;
            if(!agrees(field,Chart.normalize(r.text),ship))return false;
        }
        if(name!=1||level>1||type>1)return false;
        for(String field:new String[]{"name","level","type"}){
            String text=value(card,field);
            if(text.isEmpty()){
                if(field.equals("name"))return false;
                if(field.equals("level")&&level==0||field.equals("type")&&type==0){
                    // Only a matching class filter permits reading a cropped fallback.
                    // Neither a filter nor a name alone can stand in for level and type.
                    if(!ship.getString("type").equals(typeFilter(page)))return false;
                    String extra=field.equals("type")?hull:rank;
                    if(extra==null||!agrees(field,Chart.normalize(extra),ship))return false;
                    JSONObject weak=card.optJSONObject(field);
                    if(weak!=null&&weak.optDouble("score")>=.80&&!agrees(field,Chart.normalize(weak.optString("text")),ship))return false;
                }
            }else if(!agrees(field,text,ship)){
                // A single mark at the very edge of the OCR sheet can touch
                // LV. Require the full rank on the page, the isolated class
                // and rank, and the active class filter before dropping it.
                if(!field.equals("level")||level!=1||rank==null||hull==null||
                   !text.matches("[\\p{P}\\p{S}](?i:LV)[.]?[0-9]{1,3}")||
                   !agrees("level",text.substring(1),ship)||!agrees("level",Chart.normalize(rank),ship)||
                   !agrees("type",Chart.normalize(hull),ship)||!ship.getString("type").equals(typeFilter(page)))return false;
            }
        }
        return true;
    }
    static boolean descending(DailyPage p){
        Inspection.Line label=null;
        for(Inspection.Line r:p.rows)if(r.x>=1632&&r.x<=1822&&r.y>=539&&r.y<=621){
            if(label!=null||!r.text.matches("等级↓?"))return false;
            label=r;
        }
        if(label==null)return false;
        if(label.score>=.87)return true;
        // The small arrow and label merge. A readable exact arrow at the
        // expected position is usable only with the complete surrounding menu.
        return label.score>=.72&&label.text.equals("等级↓")&&Math.abs(label.x-1692)<28&&Math.abs(label.y-575)<22&&
            p.at("排列顺序",1678,526)&&p.at("类型",1712,669)&&p.at("快速编队",1672,313)&&
            p.at("详情关",1674,426)&&typeFilter(p)!=null;
    }
    static boolean grid(DailyPage p){return grid(p,null);}
    static boolean grid(DailyPage p,String verified){
        if(!exitGrid(p))return false;
        if(descending(p))return true;
        if(!"等级".equals(verified)||!p.at("排列顺序",1678,526)||!p.at("类型",1712,669)||typeFilter(p)==null)return false;
        int labels=0;
        for(Inspection.Line r:p.rows)if(r.x>=1632&&r.x<=1822&&r.y>=546&&r.y<=621){
            if(++labels>1||!r.text.matches("等级↓?"))return false;
        }
        return labels==1;
    }
    static boolean exitGrid(DailyPage p){
        return p.plain()&&p.has("^选择舰船")&&p.count("船坞容量")==1&&p.count("排列顺序")==1&&
            p.count("快速编队")==1&&p.has("^显示切换$")&&p.has("^全部舰船$")&&
            p.at("排列顺序",1678,526)&&p.at("快速编队",1670,311)&&p.at("类型",1712,669)&&
            p.has("^详情关$")&&p.has("^类型$")&&!p.has("替换|已选择|出售|强化素材|操作失败|是否|购买|更换中|移除|解除");
    }
    static String typeFilter(DailyPage p){
        String label=null;
        for(Inspection.Line r:p.rows){
            if(r.x<1610||r.x>1872||r.y<693||r.y>802||r.score<.87||!r.text.matches("全部|航母|重巡|驱逐|轻巡|战巡|战列|轻母|装母"))continue;
            if(label!=null)return null;
            label=r.text;
        }
        return label;
    }
    private static int color(Bitmap b,int x,int y){return b.getPixel(x*b.getWidth()/1920,y*b.getHeight()/1080);}
    private static int red(int rgb){return rgb>>16&255;}
    private static int green(int rgb){return rgb>>8&255;}
    private static int blue(int rgb){return rgb&255;}
    private static boolean usable(DailyPage p,Bitmap frame,int n,String name)throws Exception{
        int x=86+(int)Math.round(n%7*211.9),dy=432*(n/7);
        int marks=0,count=0;
        for(int yy=157;yy<193;yy+=2)for(int xx=0;xx<25;xx+=2){
            int rgb=color(frame,x+xx,yy+dy);
            if(blue(rgb)>175&&blue(rgb)>red(rgb)+90&&green(rgb)>91)marks++;
            count++;
        }
        if(marks>count*.3)return false;
        int light=0;count=0;
        for(int yy=197;yy<427;yy+=6)for(int xx=23;xx<169;xx+=5){
            int rgb=color(frame,x+xx,yy+dy);
            light+=blue(rgb)+green(rgb)+red(rgb);count++;
        }
        if(light<count*3*92)return false;
        for(int step=0;step<6;step++){
            int health=0;count=0;
            for(int yy=499;yy<518;yy++)for(int xx=16+step*26;xx<42+step*26;xx+=2){
                int rgb=color(frame,x+xx,yy+dy);
                if(green(rgb)>133&&green(rgb)>red(rgb)+11&&green(rgb)>blue(rgb)+8)health++;
                count++;
            }
            if(health<count*.28)return false;
        }
        int found=0;
        for(Inspection.Line r:p.rows){
            if(r.x<x-8||r.x>x+178||r.y<154+dy||r.y>557+dy)continue;
            if(r.text.matches(".*(修理|远征|编队|出征|破损|中破|小破|大破|离队|调整|演习|入浴).*"))return false;
            if(r.y>=498+dy&&r.score>=.87&&Passage.normalize(name).equals(Passage.normalize(r.text)))found++;
        }
        return found==1;
    }
    // The two characters begin eight pixels inside the card and occupy 62 x 30
    // at 1080p. Leave room for the lower stroke, but stop before the country.
    static String shipClass(Vision v,Bitmap frame,int x,int dy)throws Exception{
        return v.strip(frame,x+4,449+dy,x+74,485+dy,.90);
    }
    // Record geometry and agreement only, never the member, level or OCR text.
    private static void describe(String source,String field,String label,double score,JSONObject ship)throws Exception{
        String t=Chart.normalize(label);
        boolean core=field.equals("level")?t.replaceAll("[^0-9]","").equals(""+ship.getInt("level")):
            field.equals("type")?t.startsWith(ship.getString("type")):agrees(field,t,ship);
        String shape=field.equals("name")?"-":t.replaceAll("[A-Za-z]","a").replaceAll("[0-9]","d")
            .replaceAll("[一-龥]","c").replaceAll("[^dac.()★☆*]","?");
        android.util.Log.i("LadyLexStatus","formation mismatch "+source+" "+field+" conf="+Math.round(100*score)+
            " core="+core+" match="+agrees(field,t,ship)+" form="+shape);
    }
    private static boolean recheck(Vision v,DailyPage p,Bitmap frame,JSONObject card,JSONObject ship,int n)throws Exception{
        if(!"main".equals(card.optString("lock"))||card.has("activity")||!agrees("name",value(card,"name"),ship)||
            !ship.getString("type").equals(typeFilter(p)))return false;
        int x=86+(int)Math.round(n%7*211.9),dy=n/7*432;
        String hull=shipClass(v,frame,x,dy);
        String rank=v.strip(frame,x,479+dy,x+82,508+dy,.90);
        boolean valid=confirmCard(p,card,ship,n,hull,rank);
        if(!valid){
            for(String field:new String[]{"type","level","name"}){
                JSONObject box=card.optJSONObject(field);
                if(box!=null)describe("card",field,box.optString("text"),box.optDouble("score"),ship);
            }
            for(Inspection.Line line:p.rows){
                if(line.x<x-9||line.x>x+178)continue;
                double y=line.y-dy;
                if(y>=509&&y<550)describe("page","name",line.text,line.score,ship);
                if(y>=430&&y<499&&line.x<x+63)describe("page",y>=468?"level":"type",line.text,line.score,ship);
            }
        }
        android.util.Log.i("LadyLexStatus","formation details hull="+(hull!=null&&agrees("type",Chart.normalize(hull),ship))+
          " level="+(rank!=null&&agrees("level",Chart.normalize(rank),ship))+" verified="+valid);
        return valid;
    }
    // One moving strip can show a prefix and a suffix in separate frames.
    // Require the whole name twice, never count a partial label by itself.
    static final class Ribbon {
        final String target;
        int slot=-1,front=0,back=0,rounds=0;
        long portrait;
        Ribbon(String name){target=Passage.normalize(name);}
        boolean clear(){slot=-1;front=back=rounds=0;return false;}
        boolean add(int n,long stamp,String visible){
            if(slot!=n||portrait!=stamp){clear();slot=n;portrait=stamp;}
            String part=Passage.normalize(visible);
            if(n<0||n>=14||target.length()<7||!target.contains(part))return clear();
            if(part.length()<4||target.indexOf(part)!=target.lastIndexOf(part))return false;
            boolean start=target.startsWith(part),end=target.endsWith(part);
            if(!start&&!end)return false;
            if(start)front=Math.max(front,part.length());
            if(end)back=Math.max(back,part.length());
            if(front+back>=target.length()+2){
                rounds++;front=back=0;
            }
            return rounds>=2;
        }
    }
    // A competing numeric level always wins the veto. One OCR letter in
    // place of a 1 needs an exact full-page and independent local reading.
    static boolean rankNoise(String raw,int level){
        String prefix=raw.replaceFirst("^(?i:lv)[.]?","");
        return !prefix.equals(raw)&&prefix.matches("[0-9]{0,2}[iIl][0-9]{0,2}")&&
            prefix.replaceAll("[iIl]","1").equals(Integer.toString(level));
    }
    // Only track a single matching card in a stationary, class-filtered grid.
    // The stamp covers the portrait, outside the moving name and stat bands.
    private static long portraitStamp(Bitmap b,int n){
        int x=86+(int)Math.round(n%7*211.9),y=432*(n/7);
        long stamp=0;
        for(int dy=218;dy<=411;dy+=27)for(int dx=29;dx<169;dx+=23)
            stamp=stamp*31+(color(b,x+dx,y+dy)&0xf8f8f8);
        return stamp;
    }
    private static int moving(Vision v,DailyPage page,Bitmap frame,JSONObject ship,Ribbon moving)throws Exception{
        JSONArray cards=page.page.optJSONArray("cards");
        if(cards==null||cards.length()!=7&&cards.length()!=14||
            !ship.getString("type").equals(typeFilter(page))||!moving.target.equals(Passage.normalize(ship.getString("name")))){
            moving.clear();return -1;
        }
        int candidate=-1;
        String part="";
        for(int n=0;n<cards.length();n++){
            JSONObject card=cards.getJSONObject(n);
            if(!"main".equals(card.optString("lock"))||card.has("activity"))continue;
            String text=Passage.normalize(value(card,"name"));
            if(text.length()<4||!moving.target.startsWith(text)&&!moving.target.endsWith(text))continue;
            if(candidate>=0){moving.clear();return -2;}
            candidate=n;part=text;
        }
        if(moving.slot>=0&&(moving.slot>=cards.length()||portraitStamp(frame,moving.slot)!=moving.portrait||
           !"main".equals(cards.getJSONObject(moving.slot).optString("lock"))||cards.getJSONObject(moving.slot).has("activity")))
            moving.clear();
        if(candidate<0)return -1;
        int n=candidate,x=86+(int)Math.round(n%7*211.9),dy=n/7*432;
        JSONObject card=cards.getJSONObject(n);
        String rank=value(card,"level");
        if(card.getJSONObject("name").optDouble("score",0)<.93||!agrees("type",value(card,"type"),ship)||
           !(agrees("level",rank,ship)||rankNoise(rank,ship.getInt("level"))))return -1;
        int names=0,levels=0,types=0;
        for(Inspection.Line r:page.rows){
            if(r.x<x-9||r.x>x+178||r.score<.86)continue;
            double y=r.y-dy;
            if(y>=509&&y<550){
                if(!part.equals(Passage.normalize(r.text))||r.score<.92)return -1;
                names++;
            }else if(y>=468&&y<499&&r.x<x+63){
                if(!agrees("level",Chart.normalize(r.text),ship)||r.score<.92)return -1;
                levels++;
            }else if(y>=430&&y<468&&r.x<x+63){
                if(!agrees("type",Chart.normalize(r.text),ship))return -1;
                types++;
            }
        }
        if(names!=1||levels!=1||types!=1)return -1;
        if(!usable(page,frame,n,part)){moving.clear();return -2;}
        String exact=v.strip(frame,x+1,478+dy,x+86,509+dy,.90);
        if(exact==null||!agrees("level",Chart.normalize(exact),ship))return -1;
        boolean complete=moving.add(n,portraitStamp(frame,n),part);
        android.util.Log.i("LadyLexStatus","formation scroll verified="+moving.rounds+" complete="+complete);
        return complete?n:-1;
    }
    private static int locate(Vision v,DailyPage p,Bitmap frame,JSONObject ship)throws Exception{
        JSONArray cards=p.page.optJSONArray("cards");
        if(cards==null||cards.length()!=7&&cards.length()!=14)return -2;
        List<Integer> ends=ShipCards.ends(frame);
        if(ends.size()*7!=cards.length())return -2;
        for(int n=0;n<ends.size();n++)if(Math.abs(ends.get(n)-563-432*n)>5)return -2;
        int index=-1;
        for(int n=0;n<cards.length();n++){
            JSONObject r=cards.getJSONObject(n);
            if(!confirmCard(p,r,ship,n)&&!recheck(v,p,frame,r,ship,n)){
                if(agrees("name",value(r,"name"),ship)){
                    int flags=("main".equals(r.optString("lock"))?1:0)|(!r.has("activity")?2:0)|
                      (agrees("type",value(r,"type"),ship)?4:0)|(agrees("level",value(r,"level"),ship)?8:0);
                    android.util.Log.i("LadyLexStatus","formation card="+flags);
                }
                continue;
            }
            if(index>=0||!usable(p,frame,n,ship.getString("name")))return -2;
            index=n;
        }
        return index;
    }
    private void select(Vision v,Vision.Device d,int w,int h,JSONObject ship)throws Exception{
        select(v,d,w,h,ship,false);
    }
    private void select(Vision v,Vision.Device d,int w,int h,JSONObject ship,boolean narrowed)throws Exception{
        String previous=null,previousStatus=null,wanted=ship.getString("type");
        int prior=-1;
        Ribbon ribbon=new Ribbon(ship.getString("name"));
        int reads=ribbon.target.length()>=7?18:7;
        d.stage("核对替补");
        for(int attempt=0;attempt<reads;attempt++){
            Bitmap frame=d.frame();
            String filter,status;
            int n;
            try{
                if(frame.getWidth()!=w||frame.getHeight()!=h)throw new IllegalStateException("画面大小变化，未换舰");
                DailyPage p=new DailyPage(v.scan(frame));
                String sort=exitGrid(p)&&!descending(p)?v.strip(frame,1695,573,1769,617,.90):null;
                boolean list=grid(p,sort);
                if(!list){
                    int checks=(p.plain()?1:0)|(p.has("^选择舰船")?2:0)|(p.count("船坞容量")==1?4:0)|
                      (p.count("排列顺序")==1?8:0)|(p.count("快速编队")==1?16:0)|(p.has("^显示切换$")?32:0)|
                      (p.has("^全部舰船$")?64:0)|(p.has("^等级[↓]?$")?128:0)|(p.has("^详情关$")?256:0)|(p.has("^类型$")?512:0);
                    int order=0;
                    for(Inspection.Line row:p.rows)if(row.text.matches("等级↓?"))order=(int)Math.round(row.score*100);
                    android.util.Log.i("LadyLexStatus","formation panel="+checks+" order="+order+" valid="+descending(p)+" crop="+"等级".equals(sort)+
                        " overlay="+p.has("替换|已选择|出售|强化素材|操作失败|是否|购买|更换中|移除|解除"));
                }
                filter=list?typeFilter(p):null;
                if(narrowed&&!wanted.equals(filter))filter=null;
                status=filter==null?null:occupied(p,ship);
                n=filter==null||status!=null?-2:locate(v,p,frame,ship);
                if(n< -1||!wanted.equals(filter))ribbon.clear();
                else if(n== -1&&ribbon.target.length()>=7)n=moving(v,p,frame,ship,ribbon);
                android.util.Log.i("LadyLexStatus","formation relief grid="+list+" filter="+(filter!=null)+
                    " cards="+(p.page.has("cards")?p.page.getJSONArray("cards").length():0)+" candidate="+n);
            }finally{frame.recycle();}
            if(status!=null&&status.equals(previousStatus)&&filter.equals(previous))
                throw new IllegalStateException("替补暂不可用 · "+ship.getString("name")+" · "+status);
            previousStatus=status;
            if(n>=0&&prior==n&&filter.equals(previous)){
                tap(d,w,h,177+(int)Math.round(n%7*211.9),541+432*(n/7),1860);
                return;
            }
            if(!narrowed&&n==-1&&prior==-1&&filter.equals(previous)&&!wanted.equals(filter)){
                FleetFilter.apply(v,d,w,h,filter,wanted);
                select(v,d,w,h,ship,true);
                return;
            }
            if(filter==null&&attempt>=6)
                throw new IllegalStateException("舰船选择页或类型条件未确认，未换舰");
            previous=filter;prior=n;
        }
        throw new IllegalStateException("未确认空闲上锁同级替补，未点击舰船");
    }
}
