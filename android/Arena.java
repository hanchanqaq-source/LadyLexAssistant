package io.ladylex.assistant;

import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.os.SystemClock;
import java.util.*;
import java.util.regex.*;

/** Verify the roster independently before challenging or spending a free change. */
final class Arena {
    private final Inspection inspector;
    private final Vision.Device device;
    private final Vision vision;
    private final DailyRules rules;
    private final SharedPreferences book;
    private final long window=PracticeRefresh.period(System.currentTimeMillis()),day=Main.dailyDate();
    final List<String> changes=new ArrayList<>();
    Arena(Inspection inspection,Vision v,Vision.Device d,DailyRules rules){
        this(inspection,v,d,rules,null);
    }
    Arena(Inspection inspection,Vision v,Vision.Device d,DailyRules rules,SharedPreferences book){
        this.book=book;
        this.inspector=inspection;this.device=d;this.vision=v;this.rules=rules;
    }
    private DailyPage fresh()throws Exception{return new DailyPage(inspector.sync());}
    private void tap(DailyPage p,int x,int y,int delay){
        int u=Math.round(x*p.page.optInt("width")/1920f),v=Math.round(y*p.page.optInt("height")/1080f);
        if(!device.live()||!device.move(u,v,u,v,0)||!RunSafety.waitFor(device::live,delay))
            throw new IllegalStateException("演习已中断");
    }
    private static final Pattern TYPE=Pattern.compile("^([\\u4e00-\\u9fff]{2})(?:[(（][^()（）]{1,7}[）)])?$");
    static List<String> opponent(DailyPage p){
        if(!Daily.details(p)||!p.at("对手舰队详情",142,242)||!p.at("驻防舰队",556,768)||
                !p.at("刷新",1316,768)||p.has("战役奖励|出击|花费|消耗|舰队详情确认"))return null;
        List<String> types=new ArrayList<>();
        for(int i=0;i<6;i++){
            String type=null;
            for(Inspection.Line r:p.rows){
                if(Math.abs(r.x-550-i*205)>36||r.y<593||r.y>642)continue;
                Matcher m=TYPE.matcher(r.text);
                if(!m.matches()||r.score<.83||type!=null)return null;
                type=m.group(1);
                if(r.text.contains("潜")&&!type.contains("潜"))return null;
            }
            if(type==null)return null;
            types.add(type);
        }
        return types;
    }
    static String skip(DailyPage a,DailyPage b,boolean avoidSubs){
        List<String> first=opponent(a),second=opponent(b);
        if(first==null||second==null)return "舰种不清";
        if(!first.equals(second))return "前后不一致";
        if(Collections.frequency(first,"空位")==6)return "全是空位";
        if(!Daily.suitable(first,false))return "舰种不清";
        return Daily.suitable(first,avoidSubs)?"":"含潜艇";
    }
    static String evidence(DailyPage p){
        StringBuilder out=new StringBuilder();
        for(int i=0;i<6;i++){
            char status='-';
            for(Inspection.Line r:p.rows){
                if(Math.abs(r.x-550-i*205)>36||r.y<593||r.y>642)continue;
                Matcher m=TYPE.matcher(r.text);
                if(status!='-'){status='!';break;}
                if(r.score<.83||!m.matches()){status='?';continue;}
                String t=m.group(1);
                status=t.equals("空位")?'E':t.matches("潜艇|炮潜|导潜|潜母")?'S':
                    Daily.suitable(Collections.nCopies(6,t),false)?'T':'?';
            }
            out.append(status);
        }
        return out.toString();
    }
    // Only diagnose the class strip on a verified practice detail page. No
    // player name or arbitrary OCR data should leave this check.
    static String classShape(String raw){
        String t=java.text.Normalizer.normalize(raw,java.text.Normalizer.Form.NFKC);
        return t.replaceAll("[A-Za-z]","A").replaceAll("[一-龥]","C").replaceAll("[0-9]","d")
            .replaceAll("[^CAd()]","?");
    }
    private static void diagnose(DailyPage p)throws Exception{
        if(!Daily.details(p)||!p.at("对手舰队详情",142,242)||!p.at("刷新",1316,768))return;
        String stamp=evidence(p);
        for(int i=0;i<6;i++){
            if("-!?".indexOf(stamp.charAt(i))<0)continue;
            for(Inspection.Line r:p.rows)if(Math.abs(r.x-550-i*205)<=48&&r.y>=584&&r.y<=655){
                String prefix=r.text.length()<2?"":r.text.substring(0,2);
                String family=r.text.contains("潜")?"sub":
                    Daily.suitable(Collections.nCopies(6,prefix),true)?"surface":"unknown";
                android.util.Log.i("LadyLexStatus","arena class="+(i+1)+" x="+Math.round(r.x)+" y="+Math.round(r.y)+
                    " w="+Math.round(r.raw.getJSONArray("box").getInt(2)*1920.0/p.page.getInt("width"))+
                    " confidence="+Math.round(r.score*100)+" family="+family+" shape="+classShape(r.text));
            }
        }
    }
    static String concordance(String a,String b,String c){
        String seen=null;
        int count=0;
        for(String label:new String[]{a,b,c}){
            if(label==null)continue;
            if(label.length()!=2||seen!=null&&!seen.equals(label))return null;
            seen=label;count++;
        }
        return count>=2&&Daily.suitable(Collections.nCopies(6,seen),true)?seen:null;
    }
    static DailyPage confirmSurface(DailyPage p,int i,String first,String second)throws Exception{
        return verifyPrefix(p,i,concordance(first,second,null));
    }
    private static DailyPage verifyPrefix(DailyPage p,int i,String first)throws Exception{
        if(i<0||i>=6||first==null||!Daily.details(p)||
           !p.at("对手舰队详情",142,242)||!p.at("驻防舰队",556,768)||!p.at("刷新",1316,768))return null;
        int main=-1,noise=-1;
        int width=p.page.getInt("width");
        int x=550+205*i;
        for(int k=0;k<p.rows.size();k++){
            Inspection.Line r=p.rows.get(k);
            if(Math.abs(r.x-x)>46||r.y<589||r.y>652)continue;
            if(r.text.contains("潜"))return null;
            double span=r.raw.getJSONArray("box").getDouble(2)*1920/width;
            if(r.text.matches("[0-9]{1,2}")&&r.score<.78&&span<=30){
                if(noise>=0)return null;
                noise=k;continue;
            }
            String normalized=java.text.Normalizer.normalize(r.text,java.text.Normalizer.Form.NFKC);
            if(main>=0||Math.abs(r.x-x)>11||r.y<610||r.y>633||r.score<.75||
               span<90||span>170||!normalized.startsWith(first)||
               !normalized.substring(2).matches("(?:[(][A-Za-z]{0,3}[一-龥]?[)]|[一-龥][)])"))return null;
            main=k;
        }
        if(main<0)return null;
        if(noise>=0){
            Inspection.Line a=p.rows.get(main),b=p.rows.get(noise);
            double right=b.x+b.raw.getJSONArray("box").getDouble(2)*1920/width;
            if(b.x<a.x||right>a.x+70||b.y<a.y||b.y>a.y+24)return null;
        }
        org.json.JSONObject updated=new org.json.JSONObject(p.page.toString());
        org.json.JSONArray lines=updated.getJSONArray("lines");
        lines.getJSONObject(main).put("text",first).put("score",.92);
        if(noise>=0)lines.remove(noise);
        return new DailyPage(updated);
    }
    private DailyPage inspectOpponent()throws Exception{
        Bitmap b=device.frame();
        try{
            DailyPage p=new DailyPage(inspector.readFrame(b));
            if(!Daily.details(p))return p;
            String status=evidence(p);
            if(status.indexOf('S')>=0)return p;
            for(int i=0;i<6;i++){
                if("!?".indexOf(status.charAt(i))<0)continue;
                int x=550+i*205;
                String a=vision.strip(b,x-1,618,x+68,657,.92);
                String c=vision.strip(b,x+1,620,x+65,655,.92);
                String extra=(a==null)^(c==null)?vision.strip(b,x-3,616,x+69,655,.92):null;
                String agreed=concordance(a,c,extra);
                DailyPage fixed=verifyPrefix(p,i,agreed);
                android.util.Log.i("LadyLexStatus","arena strip="+(i+1)+" first="+(a!=null)+" second="+(c!=null)+
                    " extra="+(extra!=null)+" same="+(agreed!=null)+" verified="+(fixed!=null));
                if(fixed!=null)p=fixed;
            }
            return p;
        }finally{b.recycle();}
    }
    private static int countOn(DailyPage p)throws Exception{
        if(!Daily.details(p)||!p.at("对手舰队详情",142,242)||!p.at("驻防舰队",556,768)||
           p.has("更换对手|花费|扣费|价格|重置|付[款费]|[¥￥]|[xX×]\\s*\\d+|消耗|道具|购买|单价|售价|钻石|费用|代币|提示"))return -1;
        Inspection.Line button=p.only("刷新",1290,744,1342,792);
        if(button==null||button.score<.94||p.count("刷新")!=1)return -1;
        PracticeRefresh.Counter counter=new PracticeRefresh.Counter();
        for(Inspection.Line r:p.rows){
            if(r!=button&&r.text.equals("刷新"))return -1;
            double width=r.raw.getJSONArray("box").getDouble(2)*1920/p.page.getInt("width");
            counter.add(r.text,r.x,r.y,width,r.score);
        }
        return counter.value();
    }
    static int remaining(DailyPage a,DailyPage b)throws Exception{
        if(a.page.getInt("width")!=b.page.getInt("width")||a.page.getInt("height")!=b.page.getInt("height"))return -1;
        int n=countOn(a);
        return n>=0&&n==countOn(b)?n:-1;
    }
    private PracticeRefresh.State history(){
        if(book==null)throw new IllegalStateException("换对手记录不可用");
        if(book.getAll().isEmpty())return PracticeRefresh.State.empty();
        if(!book.contains("slot")||!book.contains("rows")||!book.contains("left")||!book.contains("pending"))
            throw new IllegalStateException("换对手记录不完整");
        return new PracticeRefresh.State(book.getLong("slot",0),book.getInt("rows",0),book.getInt("left",-1),
            book.getBoolean("pending",true));
    }
    private void save(PracticeRefresh.State s){
        if(!book.edit().putLong("slot",s.slot).putInt("rows",s.mask).putInt("left",s.left)
           .putBoolean("pending",s.pending).commit())throw new IllegalStateException("未能保存换对手记录，已停止");
    }
    private void checkWindow(){
        if(!device.live()||!PracticeRefresh.inWindow(window,System.currentTimeMillis())||day!=Main.dailyDate())
            throw new IllegalStateException("演习时段或页面变化，已停止");
    }
    // Log only the shape and location of possible counter fields, never names or raw OCR.
    private static void locateCounter(DailyPage p){
        if(!Daily.details(p))return;
        for(Inspection.Line r:p.rows)if(r.x>520&&r.x<1540&&r.y>648&&r.y<930&&
                (r.text.matches(".*(次数|剩余|刷新).*|[:：0-9/次]+"))){
            android.util.Log.i("LadyLexStatus","arena counter x="+Math.round(r.x)+" y="+Math.round(r.y)+
                " confidence="+Math.round(r.score*100)+" shape="+classShape(r.text));
        }
    }
    // Null means the original submarine opponent is still in view. Once a
    // change is requested the old pair of frames is never used for a gesture.
    interface Review { DailyPage read()throws Exception; }
    DailyPage[] replaceSub(int position,boolean proved,DailyPage a,DailyPage b,Review freshOpponent)throws Exception{
        String stamp=evidence(b);
        int subs=stamp.length()-stamp.replace("S","").length();
        String prefix="演习第"+position+"位·"+subs+"潜·";
        if(!proved){if(rules.refreshSubs)changes.add("演习位置未核实，未刷新");return null;}
        if(!rules.refreshSubs){changes.add(prefix+"已设置直接跳过");return null;}
        checkWindow();
        int before=remaining(a,b);
        PracticeRefresh.State ledger=history();
        String why=ledger.block(window,position,before);
        if(!why.isEmpty()){
            if(before<0)locateCounter(b);
            changes.add(prefix+why);
            return null;
        }
        PracticeRefresh.State ticket=ledger.reserve(window,position,before);
        if(ticket==null||!"含潜艇".equals(skip(a,b,true)))throw new IllegalStateException("潜艇证据变化，未刷新");
        device.stage("换对手 "+position+" · 剩"+before+"次");
        checkWindow();
        save(ticket);
        int index=changes.size();
        changes.add(prefix+"刷新结果待核对");
        checkWindow();
        tap(b,1360,789,2100);
        DailyPage next=freshOpponent.read(),confirmed=freshOpponent.read();
        checkWindow();
        int after=remaining(next,confirmed);
        PracticeRefresh.State acknowledged=ticket.finish(window,after);
        if(acknowledged==null){
            locateCounter(confirmed);
            throw new IllegalStateException("刷新后未确认次数减少一次，已停下核对");
        }
        save(acknowledged);
        String reason=skip(next,confirmed,true);
        changes.set(index,prefix+(reason.isEmpty()?"换成水面队":reason.equals("含潜艇")?"换后仍含潜艇":"换后舰种不清")+
            "·余"+after+"次");
        android.util.Log.i("LadyLexStatus","arena changed row="+position+" left="+after+
            " status="+evidence(next)+"/"+evidence(confirmed));
        if(reason.equals("前后不一致"))throw new IllegalStateException("新对手仍在变化，未挑战");
        return new DailyPage[]{next,confirmed};
    }
    private final Map<String,Integer> skipped=new LinkedHashMap<>();
    private String skippedReport(){
        if(skipped.isEmpty())return "";
        List<String> notes=new ArrayList<>();
        for(Map.Entry<String,Integer> e:skipped.entrySet())notes.add(e.getKey()+" "+e.getValue()+" 队");
        return "，跳过"+String.join("、",notes);
    }
    static android.graphics.Point closeButton(DailyPage p,Bitmap b){
        if(!Daily.details(p)||!p.at("对手舰队详情",142,242)||!p.at("刷新",1316,768))return null;
        return Bath.cross(b,1758,273);
    }
    private void dismiss()throws Exception{
        android.graphics.Point last=null;
        DailyPage p=null;
        for(int i=0;i<2;i++){
            Bitmap b=device.frame();
            try{
                p=new DailyPage(vision.scan(b));
                android.graphics.Point cross=closeButton(p,b);
                if(cross==null||last!=null&&!last.equals(cross))
                    throw new IllegalStateException("演习关闭标志不清，未挑战");
                last=cross;
            }finally{b.recycle();}
        }
        tap(p,last.x,last.y,1540);
    }
    // The result text replaces the blue button. Count it as a row, never
    // as an action. A partially completed list may have no blue buttons.
    static int listRows(DailyPage p){
        List<Integer> y=new ArrayList<>();
        for(Inspection.Line r:p.rows){
            if(r.x<=1450||r.x>=1770||r.y<104||r.y>941||r.score<.86)continue;
            if(r.text.matches("挑战|挑战结果[:：](?:SS|[SABCDE])"))y.add((int)Math.round(r.y));
        }
        Collections.sort(y);
        if(y.size()>4)return 0;
        for(int i=1;i<y.size();i++){
            int step=y.get(i)-y.get(i-1);
            if(Math.abs(step-222)>35&&Math.abs(step-444)>35)return 0;
        }
        return y.size();
    }
    // A fifth opponent is below the fold. Use the vertical thumb to
    // distinguish a completed scroll from a bounce or the same four rows.
    static int thumb(Bitmap image){
        int upper=0,lower=0;
        int[] samples={151,312,531,738,889};
        for(int x=1858;x<=1876;x++){
            int flags=0;
            for(int k=0;k<samples.length;k++){
                int y=samples[k];
                int rgb=image.getPixel(Math.round(x*image.getWidth()/1920f),Math.round(y*image.getHeight()/1080f));
                if((rgb>>16&255)>224&&(rgb>>8&255)>224&&(rgb&255)>224)flags|=1<<k;
            }
            if(flags==15)upper++;
            if(flags==30)lower++;
        }
        return upper>=3&&lower==0?1:lower>=3&&upper==0?2:0;
    }
    static int rowNumber(int y,boolean bottom){
        return (bottom?2:1)+Math.min(3,Math.max(0,Math.round((y-191)/222f)));
    }
    private boolean atEdge(int expected)throws Exception{
        for(int n=0;n<2;n++){
            if(!device.live())return false;
            Bitmap frame=device.frame();
            try{
                if(thumb(frame)!=expected)return false;
                DailyPage p=new DailyPage(inspector.readFrame(frame));
                if(!Daily.opponents(p)||listRows(p)!=4||p.has("刷新|更换对手|重置|消耗"))return false;
            }finally{frame.recycle();}
        }
        return true;
    }
    private boolean revealLast(DailyPage p)throws Exception{
        if(listRows(p)!=4||!atEdge(1))return false;
        device.stage("查看末位对手");
        int x=Math.round(948*p.page.optInt("width")/1920f),h=p.page.optInt("height");
        if(!device.live()||!device.move(x,Math.round(810*h/1080f),x,Math.round(436*h/1080f),570)||
            !RunSafety.waitFor(device::live,1650))throw new IllegalStateException("查看末位对手已中断");
        return atEdge(2);
    }
    static List<Integer> challengers(DailyPage p){
        if(!Daily.opponents(p))return Collections.emptyList();
        ArrayList<Integer> rows=new ArrayList<>();
        for(Inspection.Line r:p.rows)if(r.text.equals("挑战")&&r.x>1450&&r.x<1770&&r.y>130&&r.y<923&&r.score>=.91){
            for(Inspection.Line other:p.rows)if(other!=r&&other.x>1395&&Math.abs(other.y-r.y)<48&&
                    other.text.matches(".*(挑战|刷新|消耗|购买|重置).*"))return Collections.emptyList();
            rows.add((int)Math.round(r.y));
        }
        Collections.sort(rows);
        if(rows.size()>6)return Collections.emptyList();
        for(int i=1;i<rows.size();i++)if(rows.get(i)-rows.get(i-1)<82)return Collections.emptyList();
        return rows;
    }
    private void leave()throws Exception{
        DailyPage p=fresh();
        if(!Daily.opponents(p)||!Daily.opponents(fresh()))throw new IllegalStateException("演习列表已变化");
        tap(p,61,56,1800);
        inspector.atHome();
    }
    private void enter()throws Exception{
        device.stage("核对演习");
        inspector.atHome();inspector.step("sail");
        DailyPage p=fresh();
        if(inspector.action("battle",p.page)==null||p.only("演习",486,2,651,79)==null||
           inspector.action("battle",fresh().page)==null)throw new IllegalStateException("未确认演习导航");
        tap(p,590,51,1960);
    }
    boolean settled;
    String run()throws Exception{
        settled=false;
        enter();
        skipped.clear();
        // The game retains its scroll position when revisiting the list.
        boolean last=false,bottom=atEdge(2);
        boolean edge=bottom||rules.refreshSubs&&atEdge(1);
        for(int index=0;index<6;index++){
            DailyPage page=fresh();
            if(!Daily.opponents(page))throw new IllegalStateException("未确认演习列表，没有挑战");
            List<Integer> rows=challengers(page);
            if(index>=rows.size()){
                if(last||bottom||!revealLast(page))break;
                last=true;
                page=fresh();
                rows=challengers(page);
                if(rows.isEmpty()||rows.get(rows.size()-1)<748||!atEdge(2))break;
                index=rows.size()-1;
            }
            int y=rows.get(index);
            DailyPage check=fresh();
            List<Integer> stable=challengers(check);
            if(rows.size()!=stable.size()||Math.abs(y-stable.get(index))>6)
                throw new IllegalStateException("对手列表变动，已暂停");
            Inspection.Line button=check.only("挑战",1450,y-6,1770,y+6);
            if(button==null)throw new IllegalStateException("对手状态待核对");
            int number=last?5:rowNumber(y,bottom);
            device.stage("核对对手 "+number);
            tap(check,(int)button.x+47,(int)button.y+23,1550);
            DailyPage first=inspectOpponent(),second=inspectOpponent();
            if(!Daily.details(first)||!Daily.details(second))throw new IllegalStateException("未确认对手页，没有出战");
            String reason=skip(first,second,rules.skipSubs);
            if(reason.equals("含潜艇")){
                DailyPage[] changed=replaceSub(number,last||edge,first,second,this::inspectOpponent);
                if(changed!=null){
                    first=changed[0];second=changed[1];
                    reason=skip(first,second,true);
                }
            }
            if(!reason.isEmpty()){
                skipped.merge(reason,1,Integer::sum);
                if(reason.equals("舰种不清"))diagnose(first);
                android.util.Log.i("LadyLexStatus","arena skip row="+number+" status="+evidence(first)+"/"+evidence(second));
                device.stage("跳过 "+number+" "+reason);dismiss();
                if(last)break;
                continue;
            }
            checkWindow();
            device.stage("确认演习编队");
            // Keep our visible stop control off the first card's class and level.
            device.liftPanel(true);
            tap(second,1640,789,2250);
            return prepare();
        }
        leave();
        return "未见可挑战对手"+skippedReport();
    }
    static boolean prepPage(DailyPage p){
        Inspection.Line repair=p.only("快速修理",698,775,867,867);
        if(repair==null||!p.safeExcept(repair)||p.has("撤退|使用道具|取消|确认|确定|是否|大破|中破|小破|需要|请先|战斗结果|改造确认"))return false;
        if(!p.at("出征准备",167,29)||!p.at("综合战力",255,821)||!p.at("综合战力",1477,176)||
           !p.at("快速补给",508,822)||!p.at("装备预览",1011,822)||!p.at("自动补给",132,980)||
           p.only("开始出征",1480,915,1850,1048)==null||p.count("开始出征")!=1)return false;
        for(int n=0;n<4;n++)if(!p.at((n+1)+"队",179+n*235,146))return false;
        return true;
    }
    private static String cardValue(String s,boolean level){
        if(s==null)return null;
        s=java.text.Normalizer.normalize(s,java.text.Normalizer.Form.NFKC);
        if(level){
            Matcher m=Pattern.compile("(?i)^LV[.·。]?([1-9][0-9]{0,2})[★☆*…·.✪✰]*$").matcher(s);
            if(m.matches()&&Integer.parseInt(m.group(1))<=120)return m.group(1);
            return null;
        }
        Matcher m=TYPE.matcher(s);
        if(!m.matches()||!Daily.suitable(Collections.nCopies(6,m.group(1)),false))return null;
        return m.group(1);
    }
    static List<String> layout(DailyPage p)throws Exception{return layout(p,null,null);}
    static List<String> layout(DailyPage p,Vision v,Bitmap frame)throws Exception{
        if(!prepPage(p))return null;
        ArrayList<String> cards=new ArrayList<>();
        for(int i=0;i<6;i++){
            int dx=223*i;
            for(int n=0;n<2;n++){
                boolean level=n==1;
                Inspection.Line candidate=null;
                for(Inspection.Line r:p.rows){
                    if(Math.abs(r.x-94-dx)>32||r.y<=(level?589:552)||r.y>=(level?631:590))continue;
                    if(candidate!=null)return null;
                    candidate=r;
                }
                String value=candidate==null?null:cardValue(candidate.text,level);
                if(value==null||candidate.score<(level?.85:.82)){
                    if(v==null)return null;
                    String isolated=v.strip(frame,91+dx,level?601:565,dx+(level?194:237),level?636:604,.83);
                    String read=cardValue(isolated,level);
                    if(read==null||value!=null&&!value.equals(read)){
                        android.util.Log.i("LadyLexStatus","arena slot="+(i+1)+" field="+n+" match="+(value!=null)+
                            " confidence="+(candidate==null?0:Math.round(candidate.score*100))+" isolated="+(read!=null));
                        return null;
                    }
                    value=read;
                }
                cards.add(value);
            }
        }
        return cards;
    }
    static boolean encounter(DailyPage p){
        return p.plain()&&!p.has("大破|中破|损管|修理|使用|迂回|地图|战役|出征准备|[0-9]+[-－][0-9]+")&&
            p.has("敌方")&&p.has("阵")&&p.count("撤退")==1&&p.count("开始战斗")==1&&
            p.only("开始战斗",1530,896,1860,1056)!=null;
    }
    private static final String MOVING_TEXT="护卫舰将锁定正面的舰船,大幅降低被锁定舰船的回避。";
    static int formation(DailyPage p,String selected){
        // This single blue legend scrolls and can wrap into two separate OCR fragments.
        // A fragment must be a verbatim portion of the legend in its expected rectangle.
        Inspection.Line info=null,wrap=null;
        for(Inspection.Line r:p.rows){
            if(r.x<1085||r.x>1614||r.y<778||r.y>841||r.score<.82||!r.text.contains("锁定"))continue;
            String t=Chart.normalize(r.text).replace('.','。');
            if(t.length()<5||!MOVING_TEXT.contains(t))return -1;
            if(info==null)info=r;
            else if(wrap==null&&Math.abs(info.x-r.x)>150&&
                (r.x>info.x?t.startsWith("护卫"):info.text.startsWith("护卫")))wrap=r;
            else return -1;
        }
        if(!p.safeExcept(info,wrap)||p.count("选择阵型")!=1||
           p.has("是否|确认|确定|警告|取消|追击|大破|中破|损管|战斗结果|开始战斗"))return -1;
        int y=-1,found=0;
        Set<String> names=new HashSet<>();
        for(Inspection.Line r:p.rows){
            if(r.x<1595||r.x>1832||r.y<169||r.y>1027||r.score<.81)continue;
            if(!r.text.matches("(单纵阵|复纵阵|梯形阵|轮型阵|单横阵).*"))continue;
            String title=r.text.substring(0,3);
            if(!names.add(title))return -1;
            if(title.equals(selected))y=(int)Math.round(r.y);
            found++;
        }
        return found>=4?y:-1;
    }
    // An exercise can arrive directly at formation selection. A campaign
    // header or a supply / retreat prompt must never be treated as this path.
    static boolean direct(DailyPage p,String selected){
        return p.at("选择阵型",1710,74)&&p.has("适合炮击战")&&p.has("反潜用阵型")&&
            !p.has("([0-9]+[-－][0-9]+)|战役|迂回|地图|出征准备|撤退|使用道具|修理|损管")&&formation(p,selected)>0;
    }
    // An incomplete fragment of the moving fleet legend may warrant a
    // fresh frame. This predicate never authorizes choosing a formation.
    static boolean legendMoving(DailyPage p){
        if(!p.at("选择阵型",1710,74)||!p.has("适合炮击战")||!p.has("反潜用阵型")||
           p.has("[0-9]+[-－][0-9]+|战役|地图|迂回|使用道具|^使用|确认|确定|取消|警告|大破|中破|损管|是否|撤退|出征|追击|开始战斗|战斗结果"))return false;
        Inspection.Line first=null,other=null;
        for(Inspection.Line r:p.rows){
            if(!r.text.contains("锁定"))continue;
            if(r.x<1085||r.x>1614||r.y<778||r.y>841)return false;
            if(!r.text.matches("[护卫舰将锁定正面的船大幅降低被回避,，。．.]+")){
                String part=r.text.replaceAll("^[丨|]|[丨|]$","").replace('，',',').replace('.','。');
                if(part.length()<3||!MOVING_TEXT.contains(part))return false;
            }
            if(first==null)first=r;
            else if(other==null)other=r;
            else return false;
        }
        return first!=null&&p.safeExcept(first,other);
    }
    static int outcome(DailyPage p){
        if(!p.plain()||p.count("战斗结果")!=1||p.has("挑战|夜战|是否|追击|出征准备|继续战斗|撤回"))return 0;
        if(p.count("升级剩余经验")>=4)return 2;
        int count=0;
        for(Inspection.Line r:p.rows){
            if(!r.text.startsWith("点击继续"))continue;
            if(!r.text.matches("点击继续[.…。·]{0,4}")||r.x<1420||r.x>1854||r.y<856||r.y>1052||r.score<.81)return 0;
            count++;
        }
        return count==1&&p.count("MVP")==1?1:0;
    }
    static boolean decline(DailyPage p){
        Inspection.Line no=p.only("放弃",1152,630,1358,732);
        return no!=null&&p.safeExcept(no)&&p.count("放弃")==1&&p.count("追击")==1&&
            p.has("弹药")&&p.has("燃料")&&!p.has("购买|确定|确认|使用|取消|损管|建造|任务|重置|战斗结果");
    }
    private void pause(long ms){
        if(!RunSafety.waitFor(device::live,ms))throw new IllegalStateException("演习已中断");
    }
    private DailyPage preflight()throws Exception{
        int previous=0;
        List<String> first=null;
        for(int n=0;n<4;n++){
            Bitmap frame=device.frame();
            DailyPage p;
            int number;
            List<String> slots=null;
            try{
                p=new DailyPage(vision.scan(frame));
                if(!prepPage(p))throw new IllegalStateException("演习准备页待核对，未出战");
                number=Vision.activeFleet(frame);
                if(number==0)throw new IllegalStateException("未确认所选编队，未出战");
                if(number==rules.fleet){
                    if(!Vision.practiceHealthy(frame))throw new IllegalStateException("六个耐久条未全部确认，未出战");
                    if(!Vision.practiceStocked(frame))throw new IllegalStateException("未确认油弹充足，未出战");
                    slots=layout(p,vision,frame);
                    if(slots==null){
                        int types=0,levels=0;
                        for(Inspection.Line r:p.rows){
                            if(r.x>1390)continue;
                            if(r.y>552&&r.y<590&&TYPE.matcher(r.text).matches())types++;
                            if(r.y>=590&&r.y<627&&r.text.startsWith("LV"))levels++;
                        }
                        android.util.Log.i("LadyLexStatus","arena reading types="+types+" levels="+levels);
                        throw new IllegalStateException("本队舰种或等级不清，未出战");
                    }
                }
            }finally{frame.recycle();}
            if(n%2==0){previous=number;first=slots;continue;}
            if(number!=previous||!Objects.equals(slots,first))throw new IllegalStateException("我方编队已变化，未出战");
            if(number==rules.fleet)return p;
            if(n>1)break;
            tap(p,213+(rules.fleet-1)*235,171,1400);
        }
        throw new IllegalStateException("未切换到所选演习编队");
    }
    void resume()throws Exception{
        if(rules.resume.isEmpty())throw new IllegalStateException("未选择继续演习");
        device.stage("核对未完演习");
        fresh(); // initialize projection dimensions before relocating the overlay
        device.liftPanel(true);
        try{
            int prior=-1,flags=0;
            pause(590);
            for(int i=0;i<7;i++){
                DailyPage p=fresh();
                int result=outcome(p);
                if(result!=0&&p.only(rules.resume,110,97,412,265)!=null&&p.at("战斗结果",842,61)){
                    device.liftPanel(false);finish();return;
                }
                int y=formation(p,rules.formation);
                flags=(y>0?1:0)|(p.only(rules.resume,105,516,393,601)!=null?2:0)|
                      (p.at("选择阵型",1710,74)?4:0)|(p.has("适合炮击战")?8:0)|(p.has("反潜用阵型")?16:0);
                if(flags==31&&direct(p,rules.formation)&&prior>0&&Math.abs(y-prior)<6){
                    device.stage("选择"+rules.formation);
                    tap(p,1740,y+24,2160);
                    device.liftPanel(false);
                    finish();return;
                }
                prior=flags==31&&direct(p,rules.formation)?y:-1;
                pause(460);
            }
            android.util.Log.i("LadyLexStatus","arena resume="+flags);
            throw new IllegalStateException("未确认演习阵型与旗舰，请核对当前画面");
        }finally{device.liftPanel(false);}
    }
    private void fight()throws Exception{
        device.stage("核对演习开战");
        long end=SystemClock.elapsedRealtime()+20000;
        boolean prior=false;
        int frames=0,scrolling=0,flags=0;
        while(SystemClock.elapsedRealtime()<end&&device.live()){
            DailyPage p=fresh();
            boolean match=encounter(p);
            frames++;
            flags=(match?1:0)|(p.at("选择阵型",1710,74)?2:0)|(p.has("适合炮击战")?4:0)|
                (p.has("反潜用阵型")?8:0)|(p.safe()?16:0)|(p.has("锁定")?32:0);
            if(match&&prior){tap(p,1694,995,1360);choose();return;}
            if(direct(p,rules.formation)){
                device.stage("演习已到选阵");
                choose();return;
            }
            if(legendMoving(p)){scrolling++;prior=false;pause(480);continue;}
            if(!p.safe()||p.has("确定|确认|大破|中破|损管|是否|战役|迂回|使用道具"))break;
            prior=match;pause(380);
        }
        android.util.Log.i("LadyLexStatus","arena opening="+flags+" frames="+frames+" scrolling="+scrolling);
        throw new IllegalStateException("未能核对演习开战页，未继续");
    }
    private void choose()throws Exception{
        device.stage("选择"+rules.formation);
        long end=SystemClock.elapsedRealtime()+15000;
        int prior=-1;
        while(SystemClock.elapsedRealtime()<end&&device.live()){
            DailyPage p=fresh();
            int y=formation(p,rules.formation);
            if(y>0&&!direct(p,rules.formation))y=-1;
            if(prior>0&&y>0&&Math.abs(y-prior)<=6){tap(p,1740,y+24,2300);finish();return;}
            if(y<0&&!legendMoving(p)&&(!p.safe()||p.has("确定|确认|大破|损管|是否|使用道具")))break;
            prior=y;pause(360);
        }
        throw new IllegalStateException("演习阵型未能确认，未选择其他阵型");
    }
    // A tap during the first score animation only skips the animation.
    // Keep observing the result and never send a second tap to the same receipt.
    static boolean settled(int state,int prior,int cleared,long stableMs){
        return (state==1||state==2)&&state==prior&&state>cleared&&(state==2||stableMs>=2600L);
    }
    private void finish()throws Exception{
        device.stage("等待演习结算");
        long end=SystemClock.elapsedRealtime()+130000;
        int prior=0,cleared=0,uncertain=0,reported=0;
        long started=SystemClock.elapsedRealtime(),changed=started;
        boolean declined=false;
        while(SystemClock.elapsedRealtime()<end&&device.live()){
            DailyPage p=fresh();
            int state=decline(p)?-1:outcome(p);
            if(state!=prior)changed=SystemClock.elapsedRealtime();
            int seconds=(int)((SystemClock.elapsedRealtime()-started)/1000);
            if(state==0&&seconds>=reported+10){
                reported=seconds;device.stage("演习"+seconds+"秒");
            }
            if(state==0&&p.has("战斗结果|升级剩余经验|点击继续")){
                if(uncertain++==0)device.stage("核对战报");
                if(uncertain>=4)break;
            }else uncertain=0;
            if(state!=0&&state==prior){
                if(state==-1&&!declined){
                    device.stage("演习不追击");
                    declined=true;tap(p,1240,681,2160);
                }else if(settled(state,prior,cleared,SystemClock.elapsedRealtime()-changed)){
                    device.stage(state==1?"演习结算":"核对演习经验");
                    cleared=state;tap(p,1732,980,2100);
                }else if(state>cleared||state>0&&SystemClock.elapsedRealtime()-changed<3300L){
                    pause(490);continue;
                }else break;
                prior=0;continue;
            }
            if(cleared>0&&Daily.opponents(p)){leave();return;}
            if(state==0&&(!p.safe()||p.has("确认|确定|是否|网络异常|系统提示|使用道具")))break;
            prior=state;
            pause(state==0?1450:350);
        }
        throw new IllegalStateException("演习结算未完成核对，停止重复操作");
    }
    private String prepare()throws Exception{
        DailyPage p;
        try{p=preflight();}
        finally{device.liftPanel(false);}
        device.stage("演习"+rules.fleet+"队");
        tap(p,1698,992,2220);
        fight();
        settled=true;
        return "已结算演习 1 场"+skippedReport();
    }
}
