package io.ladylex.assistant;

import java.text.Normalizer;
import java.util.*;

/** Verified normal-world chart. Only catalogued chapter, number and title combinations are actionable. */
final class Chart {
    private static final String NUM="零一二三四五六七八九十";
    private static final Map<String,String> LABELS=new LinkedHashMap<>();
    static {
        LABELS.put("1-1","母港附近海域");LABELS.put("1-2","东北防线海域");LABELS.put("1-3","仁州附近海域");LABELS.put("1-4","深海仁州基地");LABELS.put("1-5","乌兰托附近水域");
        LABELS.put("2-1","扶桑西部海域");LABELS.put("2-2","扶桑西南海域");LABELS.put("2-3","扶桑南部海域");LABELS.put("2-4","深海扶桑基地");LABELS.put("2-5","深海前哨核心地区");LABELS.put("2-6","深海前哨北方地区");
        LABELS.put("3-1","母港南部海域");LABELS.put("3-2","东南群岛(1)");LABELS.put("3-3","东南群岛(2)");LABELS.put("3-4","星洲海峡");
        LABELS.put("4-1","克拉代夫东部海域");LABELS.put("4-2","克拉代夫西部海域");LABELS.put("4-3","泪之扉附近海域");LABELS.put("4-4","泪之扉防线");
        LABELS.put("5-1","塞浦路斯附近海域");LABELS.put("5-2","克里特附近海域");LABELS.put("5-3","马耳他附近海域");LABELS.put("5-4","直布罗陀东部海域");LABELS.put("5-5","直布罗陀要塞");
        LABELS.put("6-1","洛里昂南部海域");LABELS.put("6-2","英吉利海峡");LABELS.put("6-3","斯卡帕湾");LABELS.put("6-4","丹麦海峡");
        LABELS.put("7-1","比斯开湾");LABELS.put("7-2","马德拉海域");LABELS.put("7-3","亚速尔海域");LABELS.put("7-4","百慕大三角附近海域");LABELS.put("7-5","百慕大三角防波堤");
        LABELS.put("8-1","百慕大中心海域");LABELS.put("8-2","百慕大南群岛");LABELS.put("8-3","北加勒比海域");LABELS.put("8-4","东部海岸群岛");LABELS.put("8-5","地峡海湾");
        LABELS.put("9-1","地峡外海");LABELS.put("9-2","大洋南湾");LABELS.put("9-3","南入海口海域");LABELS.put("9-4","河口外海");LABELS.put("9-5","南大洋群岛");
        LABELS.put("10-1","极地海峡");
    }
    static String normalize(String label){
        return Normalizer.normalize(label,Normalizer.Form.NFKC).replace(" ","").replace("○","");
    }
    static boolean known(String code){return LABELS.containsKey(code);}
    static boolean title(String code,String line){
        if(!known(code))return false;
        String label=normalize(line);
        return label.equals(code+"/"+LABELS.get(code))||label.equals(code+LABELS.get(code));
    }
    static String label(String code){return LABELS.get(code);}
    static int world(String code){return Integer.parseInt(code.substring(0,code.indexOf('-')));}
    final String code;
    final int section;
    final boolean cleared,locked;
    final DailyPage page;
    private Chart(DailyPage p,String code,boolean cleared,boolean locked){
        this.page=p;this.code=code;section=world(code);this.cleared=cleared;this.locked=locked;
    }
    boolean open(){return !locked;}
    Inspection.Line chapter(int next){
        int delta=next-section;
        if(delta==0||next<1||next>10||Math.abs(delta)>3)return null;
        int y=572+delta*128;
        return page.only("第"+NUM.charAt(next)+"章",81,Math.max(122,y-35),258,Math.min(963,y+35));
    }
    private static boolean tip(Inspection.Line r){
        // The chapter-selector footer rotates independently of the chart. Never mask dialogs.
        return r.x>=22&&r.x<=82&&r.y>=973&&r.y<=1008&&r.score>.76&&r.text.length()>=10&&
            !r.text.matches(".*(支付|充值|购买|钻石|立即|网络|登录|密码|是否|确认|确定|取消|加速|重试|付费).*");
    }
    private static boolean titleRow(Inspection.Line r){
        if(r.x<=1120||r.x>=1745||r.y<=158||r.y>=248)return false;
        String text=normalize(r.text);
        return text.contains("/")||text.matches("[0-9]{1,2}-[0-9].*");
    }
    private static String identify(Inspection.Line r){
        if(r.score<.83)return null;
        String text=normalize(r.text).replace('|','/');
        for(String code:LABELS.keySet())if(text.startsWith(code)&&title(code,text))return code;
        return null;
    }
    // Report only map geometry and recognition flags, never arbitrary OCR lines.
    static void diagnose(DailyPage p){
        String name="none";
        int entries=0,chapters=0;
        for(Inspection.Line r:p.rows){
            if(titleRow(r)){
                entries++;
                name=identify(r);
                if(name==null)name="unknown len="+r.text.length()+" conf="+Math.round(100*r.score);
            }
            if(r.x<260&&r.y>120&&r.y<970&&r.text.matches("第[一二三四五六七八九十]章")&&r.score>=.87)chapters++;
        }
        android.util.Log.i("LadyLexStatus","chart title="+name+" labels="+entries+" chapters="+chapters+
            " display="+(p.only("显示",1630,863,1810,958)!=null)+" complete="+p.count("已通关")+
            " lock="+p.has("通关|未开放")+" plain="+p.plain()+" headers="+
            (p.count("出征")+p.count("演习")+p.count("远征")+p.count("战役")+p.count("决战")));
    }
    static boolean canReadDisplay(DailyPage p){
        if(!p.at("出征",300,22)||p.only("显示",1630,863,1810,958)!=null)return false;
        int count=0;
        for(Inspection.Line r:p.rows){
            if(r.x<1630||r.x>1810||r.y<863||r.y>958)continue;
            if(++count>1||!r.text.equals("显示")&&r.score>=.82)return false;
        }
        // Validate every other field before reading the control in isolation.
        return parse(p,true)!=null;
    }
    static void refine(Vision v,android.graphics.Bitmap frame,org.json.JSONObject source)throws Exception{
        DailyPage p=new DailyPage(source);
        if(!canReadDisplay(p))return;
        int matches=0;
        for(int[] rect:new int[][]{{1686,913,1764,958},{1680,909,1768,961},{1689,915,1762,956}}){
            String label=v.strip(frame,rect[0],rect[1],rect[2],rect[3],.93);
            if(label==null)continue;
            if(!label.equals("显示"))return;
            if(++matches==2)break;
        }
        if(matches!=2)return;
        // Preserve unrelated or conflicting lines for the normal safety checks.
        for(Inspection.Line r:p.rows)
            if(r.x>=1630&&r.x<=1810&&r.y>=863&&r.y<=958&&r.text.equals("显示")){
                r.raw.put("score",.93);return;
            }
        int w=frame.getWidth(),h=frame.getHeight();
        source.getJSONArray("lines").put(new org.json.JSONObject().put("text","显示").put("score",.93)
            .put("box",new org.json.JSONArray(new int[]{1686*w/1920,913*h/1080,78*w/1920,45*h/1080})));
    }
    static Chart parse(DailyPage p){return parse(p,false);}
    private static Chart parse(DailyPage p,boolean checkingDisplay){
        Inspection.Line legend=null;
        for(Inspection.Line r:p.rows)if(tip(r)){
            if(legend!=null)return null;
            legend=r;
        }
        if(!p.safeExcept(legend)||p.has("确认|确定|是否|取消|警告|继续使用|弹窗")||
           !p.at("出征",300,22)||!p.at("演习",550,22)||!p.at("远征",796,22)||!p.at("战役",1040,22)||!p.at("决战",1290,22))return null;
        boolean shown=checkingDisplay||p.only("显示",1630,863,1810,958)!=null;
        String id=null;
        boolean cleared=false,lock=false;
        for(Inspection.Line r:p.rows){
            if(r==legend)continue;
            if(r.text.matches(".*(开始战斗|选择阵型|出征准备|开始出征|战斗结果|补给舰队|活动海域|敌方|追击|回港|损管).*"))return null;
            if(titleRow(r)){
                if(id!=null||(id=identify(r))==null)return null;
            }
            if(r.text.contains("已通关")){
                if(cleared||!r.text.equals("已通关")||r.score<.87||r.x<1430||r.x>1760||r.y<244||r.y>325)return null;
                cleared=true;
            }else if(r.text.contains("通关")||r.text.contains("未开放")){
                if(r.x<540||r.x>1410||r.y<369||r.y>675||r.score<.78)return null;
                lock=true;
            }
        }
        if(id==null||(!shown&&!lock)||lock&&(shown||cleared))return null;
        Chart c=new Chart(p,id,cleared,lock);
        if(c.chapter(c.section-1)==null&&c.chapter(c.section+1)==null)return null;
        return c;
    }
    boolean same(Chart other){
        return other!=null&&other.code.equals(code)&&other.cleared==cleared&&other.locked==locked;
    }
}
