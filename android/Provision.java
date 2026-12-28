package io.ladylex.assistant;

import android.graphics.Bitmap;
import org.json.*;
import java.util.*;

/** Regular fuel, ammunition and aircraft replacements only, for the six verified slots. */
final class Provision {
    private static Inspection.Line label(DailyPage p,String text,int x,int y){
        Inspection.Line one=null;
        for(Inspection.Line r:p.rows)if(Math.abs(r.x-x)<62&&Math.abs(r.y-y)<30&&r.score>=.82&&
            Chart.normalize(r.text).replace(":","").equals(text)){
            if(one!=null)return null;
            one=r;
        }
        return one;
    }
    static boolean shown(DailyPage p){
        Inspection.Line repair=label(p,"快速修理",758,823),cost=label(p,"补给消耗",1482,182);
        if(repair==null||cost==null||!p.safeExcept(repair,cost)||p.has("确认|确定|取消|是否|警告|弹窗|受损|大破|中破|小破|使用|加速|不足"))return false;
        if(!p.at("出征准备",162,29)||!p.at("快速补给",508,823)||!p.at("综合战力",256,821)||!p.at("装备预览",1010,823)||
           !p.at("燃料",1520,268)||!p.at("弹药",1482,361)||!p.at("铝材",1516,462)||
           !p.at("开始出征",1580,978)||p.count("全部补给")!=1||!p.at("全部补给",1558,708))return false;
        for(int i=0;i<4;i++)if(!p.at((i+1)+"队",179+i*235,146))return false;
        return true;
    }
    private static int need(DailyPage p,int x,int y){
        int value=-1;
        for(Inspection.Line r:p.rows){
            if(Math.abs(r.x-x)>24||Math.abs(r.y-y)>13)continue;
            String s=Chart.normalize(r.text);
            if(!s.matches("[0-9]{1,3}/[1-9][0-9]{0,2}")||value!=-1||r.score<.85)return -1;
            int current=Integer.parseInt(s.substring(0,s.indexOf('/'))),full=Integer.parseInt(s.substring(s.indexOf('/')+1));
            if(full>350||current>full)return -1;
            value=full-current;
        }
        return value;
    }
    private static int quote(DailyPage p,int y,boolean zero){
        int value=-1;
        for(Inspection.Line r:p.rows){
            if(r.x<1514||r.x>1643||Math.abs(r.y-y)>18)continue;
            String t=Chart.normalize(r.text);
            if(value!=-1||r.score<.79)return -1;
            if(zero&&t.matches("0[0-9]{4,6}"))return 0; // a zero immediately next to the blue balance
            if(!t.matches("[0-9]{1,3}(?:[!丨|/I][0-9.Kk]*)?"))return -1;
            value=Integer.parseInt(t.split("[!丨|/I]")[0]);
        }
        return value;
    }
    static int[] cost(DailyPage p,Passage plan)throws Exception{
        return cost(p,plan,null,null);
    }
    private static void log(String info){android.util.Log.i("LadyLexStatus","passage "+info);}
    private static int isolated(DailyPage p,Vision vision,Bitmap b,int line)throws Exception{
        int y=new int[]{314,410,504}[line];
        int wide=quote(p,y,line==2);
        if(vision==null)return wide;
        // The preceding label overlaps a crop starting above y. The vertical
        // separator begins at 1643. Both crops include only the white price.
        JSONObject number=vision.digits(b,1544,y-2,1636,y+47,false);
        String read=number==null?vision.strip(b,1565,y+1,1632,y+39,.90):number.getString("text");
        if(read==null||!read.matches("0|[1-9][0-9]{0,2}")){
            if(wide<0)log("quote unreadable field="+line);
            return line==2&&wide>250?-1:wide;
        }
        int value=Integer.parseInt(read);
        if(wide>=0&&wide!=value){
            log("quote conflict field="+line);return -1;
        }
        return value;
    }
    // A larger aircraft bill needs a second reading of the itemized price, the balance
    // and a real deficit on the verified carriers. These are local spending limits.
    private static final String PLANES="(?:0|[1-9][0-9]{0,2})/[1-9][0-9]{0,2}";
    // A merged price and balance may be read as one uninterrupted number.
    // Re-read only the white price. Never reconstruct digits from the balance.
    static boolean priceProof(Vision reader,Bitmap frame,int price)throws Exception{
        if(price<=250||price>600)return false;
        String expected=Integer.toString(price);
        for(int[] box:new int[][]{{1561,506,1637,545},{1566,510,1632,546},{1568,512,1630,544}}){
            String value=reader.strip(frame,box[0],box[1],box[2],box[3],.93);
            if(value==null||!value.matches("[0-9]{1,3}"))continue;
            if(!expected.equals(value))return false;
            // Verify a complete, independently cropped three-digit string.
            JSONObject sample=reader.digits(frame,1559,509,1636,548,false);
            return sample!=null&&sample.optDouble("score")>=.93&&expected.equals(sample.optString("text"));
        }
        return false;
    }
    // The white cost, divider and blue stock are frequently returned as a
    // single token. Resolve the balance only from its own blue numeral row.
    static int blueStock(Vision reader,Bitmap b)throws Exception{
        int w=b.getWidth(),h=b.getHeight();
        int x=Math.round(1660*w/1920f),y=Math.round(501*h/1080f);
        int width=Math.round(1810*w/1920f)-x,height=Math.round(556*h/1080f)-y;
        if(width<72||height<28)return -1;
        int[] rgb=new int[width*height];
        b.getPixels(rgb,0,width,x,y,width,height);
        int first=width,last=-1,top=height,bottom=-1;
        for(int i=0;i<rgb.length;i++){
            int c=rgb[i],r=(c>>16)&255,g=(c>>8)&255,a=c&255;
            boolean ink=a>146&&g>80&&a>=g+30&&g>=r+46&&a>=r+78;
            if(ink){
                first=Math.min(first,i%width);last=Math.max(last,i%width);
                top=Math.min(top,i/width);bottom=Math.max(bottom,i/width);
            }
            rgb[i]=ink?0xffffffff:0xff141414;
        }
        if(first<.05*width||first>.18*width||top<.11*height||bottom>.89*height||
           bottom-top<.27*height||bottom-top>.64*height)return -1;
        Bitmap isolated=Bitmap.createBitmap(rgb,width,height,Bitmap.Config.ARGB_8888);
        try{
            JSONObject result=reader.digits(isolated,0,0,1920,1080,false);
            if(result==null||result.optDouble("score",0)<.93)return -1;
            String label=result.optString("text");
            if(!label.matches("[1-9][0-9]{3,5}"))return -1;
            double pitch=(last-first+1)*1920.0/w/label.length();
            return pitch>=15&&pitch<=20?Integer.parseInt(label):-1;
        }finally{isolated.recycle();}
    }
    private enum Air { ACCEPT, OVER, UNKNOWN }
    static final class AirLimit extends IllegalStateException {
        final int quote;
        AirLimit(boolean extra,int quoted){
            super("舰载机补给需"+quoted+"铝，超过"+(extra?"本次 1%":"默认 0.5%")+" 上限，未提交");
            quote=quoted;
        }
    }
    private static Air airSkip(String reason){log("air skipped "+reason);return Air.UNKNOWN;}
    static boolean largeAirBill(DailyPage p,int price,int carriers)throws Exception{
        return largeAirBill(p,price,carriers,false);
    }
    static boolean largeAirBill(DailyPage p,int price,int carriers,boolean extraAir)throws Exception{
        return airEstimate(p,price,carriers,null,null,extraAir)==Air.ACCEPT;
    }
    private static Air airEstimate(DailyPage p,int price,int carriers,Vision reader,Bitmap frame,boolean extraAir)throws Exception{
        if(price<=250||price>600||carriers<=0||carriers>=64)return airSkip("limits");
        int balance=-1,missing=0,quotes=0,priceRows=0;
        String[] cells=new String[6];
        for(Inspection.Line r:p.rows){
            String text=Chart.normalize(r.text);
            if(Math.abs(r.y-504)<21&&r.x>=1514&&r.x<=1710){
                if(r.x<1644){
                    if(++priceRows>1)return airSkip("duplicate quote");
                    quotes=1;
                    if(!text.matches(price+"(?:[!丨|/I](?:[1-9][0-9]{3,6})?)?")||r.score<.87){
                        if(r.score>=.87&&text.matches("[0-9]{1,3}(?:[!丨|/I][0-9]*)?"))return airSkip("quote mismatch");
                        quotes=0;continue;
                    }
                    if(text.length()<=4)continue;
                    text=text.substring(4);
                }
                if(balance>=0)return airSkip("ambiguous balance");
                if(r.score>=.87&&text.matches("[1-9][0-9]{3,6}"))balance=Integer.parseInt(text);
            }
            if(Math.abs(r.y-481)>16||r.x<72||r.x>1410||!text.matches(PLANES)||r.score<.9)continue;
            int slot=(int)((r.x-72)/223);
            if(slot>5||Math.abs(r.x-126-223*slot)>61||cells[slot]!=null)return airSkip("slot");
            cells[slot]=text;
        }
        if(reader!=null){
            if(quotes==0&&priceProof(reader,frame,price))quotes=1;
            int blue=blueStock(reader,frame);
            if(blue>=0&&balance>=0&&blue!=balance)return airSkip("conflicting balance");
            if(blue>=0)balance=blue;
            if(balance<0)log("blue aircraft balance not verified");
        }
        int minimum=price*(extraAir?100:200);
        if(quotes!=1||balance<0)return airSkip("quote="+quotes+" stockKnown="+(balance>=0));
        for(int i=0;i<6;i++){
            if((carriers&(1<<i))==0){
                if(cells[i]!=null)return airSkip("unexpected class");
                continue;
            }
            if(cells[i]==null&&reader!=null){
                // Depending on the badges at the left, the same counter has two alignments.
                for(int offset:new int[]{0,62}){
                    int left=87+223*i+offset;
                    String value=reader.strip(frame,left,476,left+89,512,.92);
                    if(value==null||!value.matches(PLANES))continue;
                    if(cells[i]!=null&&!value.equals(cells[i]))return airSkip("conflicting samples");
                    cells[i]=value;
                }
            }
            if(cells[i]==null)return airSkip("counter "+(i+1));
            int held=Integer.parseInt(cells[i].split("/")[0]),total=Integer.parseInt(cells[i].split("/")[1]);
            if(total>180||held>total)return airSkip("counts");
            missing+=total-held;
        }
        if(missing==0||price<missing||price>missing*18)return airSkip("quantity");
        return balance>=minimum?Air.ACCEPT:Air.OVER;
    }
    private static int[] cost(DailyPage p,Passage plan,Vision vision,Bitmap b)throws Exception{
        if(!shown(p)){log("missing supply controls");return null;}
        int fuel=0,ammo=0,carriers=0;
        for(int i=0;i<6;i++){
            int x=96+223*i;
            if(plan!=null){
                if(plan.roster.getJSONObject(i).getString("type").matches("航母|轻母|装母"))carriers|=1<<i;
                int matched=0;
                String name=Passage.normalize(plan.roster.getJSONObject(i).getString("name"));
                for(Inspection.Line r:p.rows)if(r.x>=x-14&&r.x<=x+163&&Math.abs(r.y-599)<14&&r.score>.83&&
                    Passage.normalize(r.text).equals(name))matched++;
                if(matched!=1){
                    if(vision==null||matched!=0)return null;
                    String alt=vision.strip(b,x-1,601,x+196,634,.88);
                    if(alt==null||!name.equals(Passage.normalize(alt))){log("name slot="+(i+1));return null;}
                }
            }
            int f=need(p,x,731),a=need(p,x,668);
            if(a<0||f<0){log("shortage slot="+(i+1)+" fuel="+(f>=0)+" ammo="+(a>=0));return null;}
            ammo+=a;fuel+=f;
        }
        int aluminium=isolated(p,vision,b,2),f=isolated(p,vision,b,0),a=isolated(p,vision,b,1);
        boolean extra=plan!=null&&plan.extraAir;
        Air air=aluminium<0?Air.UNKNOWN:aluminium<=250?Air.ACCEPT:airEstimate(p,aluminium,carriers,vision,b,extra);
        if(fuel>600||ammo>750||air==Air.UNKNOWN||fuel+ammo+aluminium==0||f!=fuel||a!=ammo){
            log("quote check fuel="+(f==fuel)+" ammo="+(a==ammo)+" planes="+air);
            return null;
        }
        if(air==Air.OVER){
            log("air over limit price="+aluminium+" extra="+extra);
            throw new AirLimit(extra,aluminium);
        }
        return new int[]{fuel,ammo,aluminium};
    }
    static void probe(Passage plan,Vision vision,Vision.Device d)throws Exception{
        for(int n=0;n<3;n++){
            Bitmap b=d.frame();
            try{
                DailyPage p=new DailyPage(vision.startup(b));
                if(p.page.optBoolean("blank")||p.rows.size()<3)continue;
                if(!shown(p)||Vision.activeFleet(b)!=plan.fleet)return;
                boolean ok=cost(p,plan,vision,b)!=null;
                log("return check valid="+ok);
                if(ok)return;
                if(n>=1)throw new IllegalStateException("补给明细仍待核对，未重新出发");
            }finally{b.recycle();}
        }
    }
    static void replenish(Passage plan,Vision vision,Vision.Device d,Inspection nav)throws Exception{
        int[] before=null;
        for(int n=0;n<2;n++){
            Bitmap b=d.frame();
            int[] due;
            try{
                if(Vision.activeFleet(b)!=plan.fleet)throw new IllegalStateException("补给队号不符");
                due=cost(new DailyPage(vision.scan(b)),plan,vision,b);
            }finally{b.recycle();}
            if(due==null||n>0&&!Arrays.equals(before,due))throw new IllegalStateException("舰名、油弹缺口或报价未核对，未补给");
            before=due;
        }
        d.stage("补给本队");
        android.util.Log.i("LadyLexStatus","passage stock fuel="+before[0]+" ammo="+before[1]+" aircraft="+before[2]);
        Bitmap b=d.frame();
        DailyPage last;
        try{
            last=new DailyPage(vision.scan(b));
            if(Vision.activeFleet(b)!=plan.fleet||!Arrays.equals(before,cost(last,plan,vision,b)))throw new IllegalStateException("补给报价变化，未补给");
        }finally{b.recycle();}
        int x=Math.round(1635*last.page.getInt("width")/1920f),y=Math.round(732*last.page.getInt("height")/1080f);
        if(!plan.validSupplyDay())throw new IllegalStateException("任务已换日，未提交补给");
        if(!d.live()||!d.move(x,y,x,y,0)||!RunSafety.waitFor(d::live,2530))throw new IllegalStateException("补给中断，未重复提交");
        DailyPage result=new DailyPage(nav.sync());
        if(shown(result))nav.step("leaveSupply");
        else if(!Arena.prepPage(result))throw new IllegalStateException("未核对补给结果，未重复提交");
    }
}
