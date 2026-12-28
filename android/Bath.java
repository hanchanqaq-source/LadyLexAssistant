package io.ladylex.assistant;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Point;
import android.os.SystemClock;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Native daily bath. Never touches a tool, a per-ship damage button or a generic confirmation. */
final class Bath {
    private static final Pattern STOP=Pattern.compile("立即|确认|确定|是否|加速|取消|购买|充值|使用|消耗|支付|付费|钻石|验证码|登录|隐私|聊天|邮件|重连|公告|网络异常|退出|删除|用户协议|不足");
    private static final Pattern BOARD=Pattern.compile("搓背|放弃|放棄|成功|失败|箭头|选择受损");
    private static final Pattern TIMER=Pattern.compile("(?<![0-9])([0-9]{1,2})[:.：]([0-9]{2})[:.：]([0-9]{2})[.。]?$");
    private static final String KEYS="RDLU";
    private static int sx(int v,int width){return Math.round(v*width/1920f);}
    private static int sy(int v,int height){return Math.round(v*height/1080f);}
    private static double dist(Point a,Point b){return Math.hypot(a.x-b.x,a.y-b.y);}
    static final class Row {
        String text;
        int x,y,right;
        double score;
        Row(JSONObject p,int w,int h)throws Exception{
            JSONArray a=p.getJSONArray("box");
            text=p.getString("text");score=p.getDouble("score");
            int u=a.getInt(0),v=a.getInt(1),s=a.getInt(2),t=a.getInt(3);
            if(u<0||v<0||s<1||t<1||u+s>w||v+t>h||!(score>=0&&score<=1))
                throw new IllegalStateException("浴场读数异常");
            x=Math.round(u*1920f/w);right=Math.round((u+s)*1920f/w);y=Math.round(v*1080f/h);
        }
    }
    private static List<Row> parse(JSONObject p,boolean selection)throws Exception{
        int w=p.getInt("width"),h=p.getInt("height");
        JSONArray raw=p.getJSONArray("lines");
        if(h<640||h>4320||Math.abs((double)w/h-16.0/9)>.018||raw.length()>180)return Collections.emptyList();
        List<Row> rows=new ArrayList<>();
        for(int i=0;i<raw.length();i++){
            Row r=new Row(raw.getJSONObject(i),w,h);
            if(STOP.matcher(r.text).find()||r.text.contains("快速修")&&!(selection&&r.text.equals("快速修理")))
                return Collections.emptyList();
            rows.add(r);
        }
        return rows;
    }
    private static boolean room(List<Row> rows){
        boolean pick=false,decor=false;
        Set<String> names=new HashSet<>();
        for(Row r:rows)if(r.score>=.82){
            if(r.text.equals("选择舰船")&&r.right>1680&&r.y<125)pick=true;
            if(r.text.equals("更换装饰")&&r.right>1710&&r.y>201&&r.y<343)decor=true;
            if(r.text.endsWith("号浴场")&&r.right<315&&r.y>153&&r.y<528)names.add(r.text);
        }
        return rows.size()<=80&&pick&&decor&&names.size()>=2;
    }
    private static boolean idleRoom(List<Row> rows){
        for(Row r:rows)if(BOARD.matcher(r.text).find())return false;
        return room(rows);
    }
    static List<Point> targets(JSONObject p)throws Exception{
        List<Row> rows=parse(p,false);
        if(!idleRoom(rows))return Collections.emptyList();
        List<Point> pts=new ArrayList<>();
        for(Row r:rows){
            Matcher m=TIMER.matcher(r.text);
            if(!m.find()||r.score<.82||r.right<=238||r.right>=1170||r.y<=564||r.y>=756)continue;
            int h=Integer.parseInt(m.group(1)),min=Integer.parseInt(m.group(2)),s=Integer.parseInt(m.group(3));
            if(min>=60||s>=60||h*3600+min*60+s<20)continue;
            Point pt=new Point(r.right-83,r.y+169);
            for(Point old:pts)if(dist(pt,old)<.055*1920)return Collections.emptyList();
            pts.add(pt);
        }
        if(pts.size()>4)return Collections.emptyList();
        pts.sort((a,b)->a.y==b.y?b.x-a.x:b.y-a.y);
        return pts;
    }
    static List<Point> eligible(List<JSONObject> previous,JSONObject after)throws Exception{
        List<Point> seen=new ArrayList<>(),out=new ArrayList<>();
        for(JSONObject p:previous){
            List<Row> rows=parse(p,false);
            if(!idleRoom(rows))return out;
            for(Row r:rows)if(TIMER.matcher(r.text).find())seen.add(new Point(r.right-83,r.y+169));
        }
        for(Point pt:targets(after)){
            boolean fresh=true;
            for(Point old:seen)if(dist(pt,old)<.042*1920)fresh=false;
            if(fresh)out.add(pt);
        }
        return out;
    }
    private static boolean aligned(List<Row> rows,String text,int x,int y,double confidence){
        int n=0;
        for(Row r:rows)if(text.equals(r.text)){
            boolean textOnly=(text.equals("全部入浴")||text.equals("全部修理"))&&Math.abs(x+76-r.x)<18;
            if((!textOnly&&Math.abs(x-r.x)>66)||Math.abs(y-r.y)>38||r.score<confidence)return false;
            n++;
        }
        return n==1;
    }
    private static boolean lineup(JSONObject p)throws Exception{
        List<Row> rows=parse(p,false);
        for(Row r:rows)if(r.text.matches("出征准备|快速编队|全部入浴"))return false;
        return aligned(rows,"编队",296,23,.84)&&aligned(rows,"补给",548,23,.84)&&
               aligned(rows,"装备",792,23,.84)&&aligned(rows,"修理舰船",1706,27,.84);
    }
    private static boolean sameSize(JSONObject p,Bitmap b)throws Exception{
        return b.getWidth()==p.getInt("width")&&b.getHeight()==p.getInt("height");
    }
    private static double[] region(Bitmap b,int left,int top,int right,int bottom){
        int w=b.getWidth(),h=b.getHeight();
        double[] avg=new double[4];
        int n=0;
        for(int x=sx(left,w);x<sx(right,w);x++)for(int y=sy(top,h);y<sy(bottom,h);y++){
            int rgb=b.getPixel(x,y);
            int r=Color.red(rgb),g=Color.green(rgb),v=Color.blue(rgb);
            avg[0]+=v;avg[1]+=g;avg[2]+=r;avg[3]+=Math.max(Math.max(v,g),r)-Math.min(Math.min(v,g),r);
            n++;
        }
        for(int i=0;i<4;i++)avg[i]/=n;
        return avg;
    }
    // The accessibility stop control is left of the card columns. It is included
    // in some MediaProjection frames. Prove the list is blank independently.
    private static boolean blankList(Bitmap b){
        int w=b.getWidth(),h=b.getHeight(),total=0,empty=0;
        for(int y=273;y<950;y+=16)for(int x=135;x<1780;x+=17){
            if(x<246&&y>384&&y<686)continue;
            int rgb=b.getPixel(sx(x,w),sy(y,h)),r=Color.red(rgb),g=Color.green(rgb),v=Color.blue(rgb);
            if(Math.min(Math.min(r,g),v)>213&&Math.max(Math.max(r,g),v)-Math.min(Math.min(r,g),v)<9)empty++;
            total++;
        }
        return empty*1000>=total*998;
    }
    private static final String[] HEADS={"选择受损舰船","快速修理","全部入浴","全部修理"};
    private static final int[][] AREAS={{69,54,319,124},{711,145,862,204},{1294,154,1455,209},{1597,154,1757,209}};
    static int switchIndex(JSONObject page)throws Exception{
        int w=page.getInt("width"),h=page.getInt("height"),index=-1;
        JSONArray data=page.getJSONArray("lines");
        if(data.length()<4||data.length()>180||h<640||h>4320||Math.abs((double)w/h-16.0/9)>.018)return -1;
        List<Row> rows=new ArrayList<>();
        for(int i=0;i<data.length();i++){
            Row r=new Row(data.getJSONObject(i),w,h);
            if(STOP.matcher(r.text).find())return -1;
            if(r.text.contains("快速修")){
                if(index!=-1||r.x<493||r.x>754||r.y<132||r.y>182||r.right<791||r.right>994||
                   !r.text.matches("[0-9]{0,6}[|｜]?快速修理?[○〇口O0o。·.□]{0,2}"))return -1;
                index=i;
            }else rows.add(r);
        }
        return aligned(rows,HEADS[0],81,74,.84)&&aligned(rows,HEADS[2],1226,150,.84)&&
            aligned(rows,HEADS[3],1532,148,.84)?index:-1;
    }
    static void refine(Vision v,JSONObject page,Bitmap image)throws Exception{
        if(!sameSize(page,image))return;
        List<Row> rows=parse(page,true);
        if(rows.isEmpty()){
            int index=switchIndex(page);
            if(index<0)return;
            // The count or circular switch can touch this label. Read only the label.
            // Its text cannot prove the switch position or supply a stock value.
            String left=v.strip(image,711,145,862,204,.93),right=v.strip(image,718,150,859,201,.93);
            android.util.Log.i("LadyLexStatus","bath switch label="+HEADS[1].equals(left)+"/"+HEADS[1].equals(right));
            if(!HEADS[1].equals(left)||!HEADS[1].equals(right))return;
            int w=image.getWidth(),h=image.getHeight();
            page.getJSONArray("lines").getJSONObject(index).put("text",HEADS[1]).put("score",.93)
                .put("box",new JSONArray(new int[]{sx(724,w),sy(158,h),sx(133,w),sy(41,h)}));
            rows=parse(page,true);
            if(rows.isEmpty())return;
        }
        boolean[] read=new boolean[4];
        int found=0;
        for(int i=0;i<4;i++){
            int[] a=AREAS[i];
            if(aligned(rows,HEADS[i],i==2?1226:i==3?1532:a[0]+8,a[1]+12,.84)){found++;read[i]=true;}
        }
        if(found<2)return;
        int w=image.getWidth(),h=image.getHeight();
        for(int i=0;i<4;i++)if(!read[i]){
            int[] a=AREAS[i];
            String t=HEADS[i];
            if(!t.equals(v.strip(image,a[0],a[1],a[2],a[3],.9)))continue;
            JSONArray data=page.getJSONArray("lines");
            int matches=0,index=-1;
            for(int j=0;j<rows.size();j++)if(rows.get(j).text.equals(t)){
                Row old=rows.get(j);matches++;
                if((Math.abs(a[0]+8-old.x)<40||i>=2&&Math.abs(a[0]-66-old.x)<35)&&Math.abs(a[1]+12-old.y)<35)index=j;
            }
            if(matches==1&&index>=0)data.getJSONObject(index).put("score",.9);
            else if(matches==0)data.put(new JSONObject().put("text",t).put("score",.9).put("box",
                new JSONArray(new int[]{sx(a[0],w),sy(a[1]+6,h),sx(a[2]-a[0],w),sy(36,h)})));
        }
        refineCards(v,page,image);
    }
    // Keep a timer on one card from corroborating an unreadable HP on another.
    private static int hpSlot(Row row){
        if(row.y<739||row.y>796||!row.text.matches("[0-9]{1,3}/[0-9]{1,3}"))return -1;
        int slot=Math.round((row.x-284)/290f);
        return slot>=0&&slot<6&&Math.abs(row.x-284-290*slot)<46?slot:-1;
    }
    private static int timeSlot(Row row){
        if(row.y<912||row.y>980||!row.text.contains("耗时"))return -1;
        int slot=Math.round((row.x-110)/290f);
        return slot>=0&&slot<6&&Math.abs(row.x-110-290*slot)<44?slot:-1;
    }
    private static String cardKey(List<Row> rows){
        int timers=0,health=0;
        String[] values=new String[6];
        for(Row r:rows){
            if(r.y>805&&r.text.contains("耗时")){
                int slot=timeSlot(r);
                if(slot<0||r.score<.79||(timers&(1<<slot))!=0)return null;
                timers|=1<<slot;
            }
            if(r.y<=690||r.y>=835||!r.text.matches("[0-9]{1,3}/[0-9]{1,3}"))continue;
            int slot=hpSlot(r);
            if(slot<0||r.score<=.79||(health&(1<<slot))!=0)return null;
            String[] parts=r.text.split("/");
            int current=Integer.parseInt(parts[0]),max=Integer.parseInt(parts[1]);
            if(current<=0||current>=max||max>300)return null;
            values[slot]=r.text;
            health|=1<<slot;
        }
        return health>0&&health==timers&&(health&(health+1))==0?Arrays.toString(values):null;
    }
    static boolean sameCards(JSONObject first,JSONObject second)throws Exception{
        String key=cardKey(parse(first,true));
        return key!=null&&key.equals(cardKey(parse(second,true)));
    }
    private static void refineCards(Vision v,JSONObject page,Bitmap image)throws Exception{
        List<Row> rows=parse(page,true);
        if(!headers(rows)||cardKey(rows)!=null)return;
        int w=image.getWidth(),h=image.getHeight();
        for(int i=0;i<6;i++){
            boolean clock=false,ratio=false,card=false;
            int x=290*i;
            for(Row r:rows){
                if(i==timeSlot(r))clock=true;
                if(i==hpSlot(r))ratio=true;
                if(r.x>90+x&&r.x<352+x&&r.y>=698&&r.y<860&&r.score>.86&&
                   (r.text.contains("号舰")||r.text.toUpperCase(Locale.ROOT).matches("LV[.]?[0-9]{1,3}.*")))card=true;
            }
            if(!card||clock==ratio)continue;
            boolean hp=clock;
            int l=(hp?263:101)+x,t=hp?771:939,r=(hp?354:174)+x,b=hp?798:982;
            String a=v.strip(image,l,t,r,b,.91);
            if(a==null||!(hp?a.matches("[0-9]{1,3}/[0-9]{1,3}"):a.matches("耗时[:：]?")))continue;
            String other=v.strip(image,l-4,t-2,r+2,b+2,.91);
            if(!a.equals(other))continue;
            page.getJSONArray("lines").put(new JSONObject().put("text",a).put("score",.91).put("box",
                new JSONArray(new int[]{sx(l,w),sy(t,h),sx(r-l,w),sy(b-t,h)})));
        }
    }
    private static boolean headers(List<Row> rows){
        return aligned(rows,"选择受损舰船",81,74,.84)&&aligned(rows,"快速修理",724,158,.84)&&
            aligned(rows,"全部入浴",1226,150,.84)&&aligned(rows,"全部修理",1532,148,.84);
    }
    static void diagnostics(JSONObject p,Bitmap b)throws Exception{
        List<Row> rows=parse(p,true);
        int clocks=0,ratios=0;
        for(Row r:rows){
            if(timeSlot(r)>=0)clocks|=1<<timeSlot(r);
            if(hpSlot(r)>=0&&r.score>.79)ratios|=1<<hpSlot(r);
        }
        int bits=0,body=0;
        for(Row r:rows)if(r.y>380)body++;
        if(aligned(rows,"选择受损舰船",81,74,.84))bits|=1;
        if(aligned(rows,"快速修理",724,158,.84))bits|=2;
        if(aligned(rows,"全部入浴",1226,150,.84))bits|=4;
        if(aligned(rows,"全部修理",1532,148,.84))bits|=8;
        if(bits==0){
            // Never include a recognized string, account or stock in this diagnostic.
            int count=0,blocked=0,quick=0,head=0;
            JSONArray raw=p.getJSONArray("lines");
            for(int i=0;i<raw.length();i++){
                Row r=new Row(raw.getJSONObject(i),p.getInt("width"),p.getInt("height"));
                if(r.y>70&&r.y<205)head++;
                if(STOP.matcher(r.text).find())blocked++;
                if(r.text.contains("快速修")&&!r.text.equals("快速修理")){
                    quick++;
                    android.util.Log.i("LadyLexStatus","bath label area="+r.x+"/"+r.y+"/"+r.right+" prefix="+
                        r.text.indexOf("快速修")+" length="+r.text.length()+" full="+r.text.contains("快速修理"));
                }
                if(r.text.contains("修理")||r.text.contains("入浴")||r.text.contains("受损"))count++;
            }
            if(count>0)android.util.Log.i("LadyLexStatus","bath unverified lines="+raw.length()+" parsed="+rows.size()+
                " caution="+blocked+" quick="+quick+" top="+head+" labels="+count);
            return;
        }
        double[] toggle=region(b,872,165,952,198);
        android.util.Log.i("LadyLexStatus","bath labels="+bits+" state="+panel(p,b)+" rows="+rows.size()+
            " body="+body+" clocks="+clocks+" hp="+ratios+" clear="+blankList(b)+" toggle="+(int)toggle[0]+"/"+(int)toggle[3]+" x="+(dismiss(p,b)!=null));
    }
    static Point recover(JSONObject p,Bitmap b)throws Exception{
        if(idleRoom(parse(p,false)))return new Point(91,72);
        if(result(p)!=null)return new Point(960,634);
        if(b==null||!sameSize(p,b))return null;
        // Only the top-right X can be used for startup recovery. Do not
        // attempt either repair button until a new, complete inspection.
        return headers(parse(p,true))?cross(b,1835,96):dismiss(p,b);
    }
    static String panel(JSONObject p,Bitmap b)throws Exception{
        if(!sameSize(p,b))return null;
        List<Row> rows=parse(p,true);
        if(!aligned(rows,"选择受损舰船",81,74,.84)||!aligned(rows,"快速修理",724,158,.84)||
           !aligned(rows,"全部入浴",1226,150,.84))return null;
        boolean fourth=aligned(rows,"全部修理",1532,148,.84);
        double[] toggle=region(b,872,165,952,198);
        if((toggle[0]+toggle[1]+toggle[2])/3<=150||toggle[3]>=11)return null;
        boolean body=false;
        for(Row r:rows){
            if(r.y>380&&!(r.x<215&&r.y<667&&r.right<260&&
                    r.text.matches("等待母港|返回母港|检查入浴|自然入浴|停止|核对快修库存")))body=true;
        }
        if(!body){
            // A blank list can only be closed through a separately detected X.
            // A partial title must never authorise a natural-bath action.
            if(!blankList(b))return null;
            if(!fourth){
                for(double[] color:new double[][]{region(b,1206,140,1458,212),region(b,1500,140,1737,212)})
                    if(color[0]<146||color[0]-color[2]<68||color[0]-color[1]<26)return null;
            }
            return "empty";
        }
        if(!fourth)return null;
        if(cardKey(rows)==null)return null;
        double[] left=region(b,1206,140,1458,212);
        return left[0]>146&&left[0]-left[2]>68&&left[0]-left[1]>26?"normal":null;
    }
    static Point dismiss(JSONObject p,Bitmap b)throws Exception{
        if(!"empty".equals(panel(p,b)))return null;
        return cross(b,1835,96);
    }
    static Point cross(Bitmap b,int baseX,int baseY){
        int w=b.getWidth(),h=b.getHeight();
        Point target=null;double best=60;
        int[] crop=new int[57*57];
        for(int y=-28;y<=28;y++)for(int x=-28;x<=28;x++)
            crop[(y+28)*57+x+28]=b.getPixel(sx(baseX+x,w),sy(baseY+y,h));
        for(int cx=-6;cx<=6;cx+=2)for(int cy=-6;cy<=6;cy+=2){
            double white=0,blue=0,mean=0;int count=0,other=0;
            for(int x=-21;x<=21;x++)for(int y=-21;y<=21;y++){
                int px=crop[(cy+y+28)*57+cx+x+28],r=Color.red(px),g=Color.green(px),v=Color.blue(px);
                int d=Math.abs(Math.abs(y)-Math.abs(x));
                if(d<=2&&Math.max(Math.abs(y),Math.abs(x))<15){
                    white+=Math.min(Math.min(v,r),g);count++;
                }
                if(d>9){blue+=v-r;mean+=(v+g+r)/3.0;other++;}
            }
            if(white/count<168||blue/other<68)continue;
            double score=white/count-mean/other-.03*Math.hypot(cx,cy);
            if(score>best){target=new Point(baseX+cx,baseY+cy);best=score;}
        }
        return target;
    }
    private static double segment(int x,int y,int ax,int ay,int bx,int by){
        double u=Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/
            (double)((bx-ax)*(bx-ax)+(by-ay)*(by-ay))));
        return Math.hypot(x-ax-u*(bx-ax),y-ay-u*(by-ay));
    }
    private static int[][] masks(){
        int[][] values=new int[8][125*125];
        int[] sizes=new int[8];
        for(int x=-62;x<=62;x++)for(int y=-62;y<=62;y++){
            double d=Math.min(segment(x,y,-44,0,44,0),
                Math.min(segment(x,y,3,-42,44,0),segment(x,y,3,42,44,0)));
            if(d>=6&&!(d>10&&d<15))continue;
            int dx=x,dy=y;
            for(int i=0;i<4;i++){
                int k=2*i+(d<6?0:1);
                values[k][sizes[k]++]=dy*1920+dx;
                int swap=dx;dx=-dy;dy=swap;
            }
        }
        for(int i=0;i<8;i++)values[i]=Arrays.copyOf(values[i],sizes[i]);
        return values;
    }
    private static final int[][] MASK=masks();
    private static double mean(int[] p,int pos,int[] mask){
        long total=0;
        for(int step:mask)total+=p[pos+step];
        return total/(3.0*mask.length);
    }
    static String directions(JSONObject p,Bitmap image)throws Exception{
        if(!sameSize(p,image))return null;
        List<Row> rows=parse(p,false);
        if(!room(rows))return null;
        boolean quit=false,hint=false;
        for(Row r:rows){
            if(r.score>=.64&&r.text.matches("放弃|放棄")&&r.right>1660&&r.y>916)quit=true;
            if(r.score>=.82&&r.y>930&&r.y<1064&&r.text.contains("箭头")&&r.text.contains("滑屏")&&r.text.contains("搓背"))hint=true;
        }
        if(!quit||!hint)return null;
        int w=image.getWidth(),h=image.getHeight();
        int[] row=new int[w],region=new int[1920*142];
        boolean live=false;
        for(int y=sy(796,h);y<sy(823,h)&&!live;y++){
            image.getPixels(row,0,w,0,y,w,1);
            int count=0;
            for(int x=sx(314,w);x<sx(1604,w);x++)
                if(Color.blue(row[x])<110&&Color.red(row[x])>168&&Color.green(row[x])>45)count++;
            live=count>=w*.345;
        }
        if(!live)return null;
        for(int y=0;y<142;y++){
            image.getPixels(row,0,w,0,sy(y+595,h),w,1);
            for(int x=0;x<1920;x++){
                int color=row[Math.min(w-1,sx(x,w))];
                region[y*1920+x]=Color.red(color)+Color.green(color)+Color.blue(color);
            }
        }
        StringBuilder result=new StringBuilder();
        for(int col=0;col<6;col++){
            int center=Math.round(1920f*(2+col)/9);
            double top=-1000,next=-1000;
            int which=0;
            for(int i=0;i<4;i++){
                double best=-1000;
                for(int x=center-4;x<=center+4;x+=2)for(int y=66;y<=74;y+=2){
                    int pos=1920*y+x;
                    best=Math.max(best,mean(region,pos,MASK[i*2])-mean(region,pos,MASK[i*2+1]));
                }
                if(best>top){next=top;top=best;which=i;}
                else if(best>next)next=best;
            }
            if(top<16||top-next<6)return null;
            result.append(KEYS.charAt(which));
        }
        return result.toString();
    }
    private static String result(JSONObject p)throws Exception{
        List<Row> rows=parse(p,false);
        if(!room(rows))return null;
        boolean success=false,credit=false,miss=false;
        for(Row r:rows)if(r.score>=.82){
            if(r.x>590&&r.x<1000&&r.y>555&&r.y<706&&r.text.matches("搓背成功[!！。]?"))success=true;
            if(r.x>590&&r.x<1000&&r.y>555&&r.y<706&&r.text.matches("搓背失败[!！。]?"))miss=true;
            if(r.text.replace('％','%').contains("修理时间减少10%")&&r.y>683&&r.y<792)credit=true;
        }
        return success&&credit&&!miss?"ok":miss&&!success&&!credit?"miss":null;
    }
    private final Inspection inspection;
    private final Vision vision;
    private final Vision.Device device;
    private Bitmap image;
    private JSONObject page;
    private int w,h;
    Bath(Context context,Vision v,Vision.Device d)throws Exception{
        inspection=new Inspection(context);vision=v;device=d;
    }
    private void fresh()throws Exception{
        if(!device.live())throw new IllegalStateException("游戏不在前台");
        if(image!=null)image.recycle();
        image=device.frame();
        if(w==0){w=image.getWidth();h=image.getHeight();}
        if(w!=image.getWidth()||h!=image.getHeight())throw new IllegalStateException("画面尺寸已改变，暂停入浴");
        page=vision.scan(image);
        refine(vision,page,image);
        if(!device.live())throw new IllegalStateException("游戏不在前台");
    }
    private void move(int x,int y,int a,int b,int ms)throws Exception{
        if(!device.live()||!device.move(sx(x,w),sy(y,h),sx(a,w),sy(b,h),ms))
            throw new IllegalStateException("操作中断，已停止入浴");
    }
    private void tap(int x,int y)throws Exception{move(x,y,x,y,0);}
    private Point action(String key)throws Exception{
        switch(key){
            case "port":return inspection.action("quests",page)!=null?new Point(1574,1012):null;
            case "dock":return lineup(page)?new Point(1760,43):null;
            case "choose":return idleRoom(parse(page,false))?new Point(1769,77):null;
            case "close":return dismiss(page,image);
            case "natural":return "normal".equals(panel(page,image))?new Point(1340,182):null;
            case "leaveRoom":return idleRoom(parse(page,false))?new Point(91,72):null;
            case "leaveDock":return lineup(page)?new Point(65,60):null;
            default:return null;
        }
    }
    private JSONObject step(String key)throws Exception{
        Point point=action(key);
        if(point==null)throw new IllegalStateException("未确认船坞或浴场，已暂停");
        JSONObject first=page;
        fresh();
        if(!point.equals(action(key))||key.equals("natural")&&!sameCards(first,page))
            throw new IllegalStateException("入浴前画面已变化，已停止");
        JSONObject previous=page;
        tap(point.x,point.y);SystemClock.sleep(1660);fresh();
        return previous;
    }
    private void play(List<Point> points)throws Exception{
        for(Point original:points){
            Point pt=null;
            int streak=0;
            for(int i=0;i<5;i++){
                if(i!=0){
                    if(streak==0)SystemClock.sleep(280);
                    fresh();
                }
                if(!idleRoom(parse(page,false)))return;
                int hits=0;
                for(Point p:targets(page))if(dist(p,original)<.021*1920){pt=p;hits++;}
                streak=hits==1?streak+1:0;
                if(streak==2)break;
            }
            if(streak<2||pt==null){device.stage("未连续读到新增计时，跳过该舰搓背");continue;}
            device.stage("核对箭头");
            long start=SystemClock.elapsedRealtime();
            tap(pt.x,pt.y);
            SystemClock.sleep(880);fresh();
            if(idleRoom(parse(page,false)))continue;
            String order=directions(page,image);
            if(order==null)throw new IllegalStateException("搓背提示不完整，保留画面供核对");
            for(int i=0;i<6;i++){
                if(SystemClock.elapsedRealtime()-start>7850)throw new IllegalStateException("搓背时间不足，请核对计时");
                int k=KEYS.indexOf(order.charAt(i));
                int x=k==0?160:k==2?-160:0,y=k==1?160:k==3?-160:0;
                move(960-x,527-y,960+x,527+y,125);
                if(i<5&&!RunSafety.waitFor(device::live,141))throw new IllegalStateException("搓背已停止");
            }
            String outcome=null;
            boolean verified=false;
            long deadline=SystemClock.elapsedRealtime()+10800;
            while(device.live()&&SystemClock.elapsedRealtime()<deadline){
                if(!RunSafety.waitFor(device::live,370))break;
                fresh();
                String current=result(page);
                if(current!=null&&current.equals(outcome)){verified=true;break;}
                outcome=current;
                if(parse(page,false).isEmpty())break;
            }
            if(!verified)throw new IllegalStateException("未核实搓背结果，请检查游戏画面");
            device.stage("ok".equals(outcome)?"减时10%":"搓背未成功");
            tap(960,634);SystemClock.sleep(1350);fresh();
        }
    }
    static JSONObject stock(JSONObject p)throws Exception{
        int w=p.getInt("width"),h=p.getInt("height");
        JSONArray lines=p.getJSONArray("lines"),head=new JSONArray();
        JSONObject[] values=new JSONObject[3];
        int[] xs={161,369,539};
        for(int n=0;n<lines.length();n++){
            JSONObject line=lines.getJSONObject(n);
            Row r=new Row(line,w,h);
            if(r.text.matches("选择受损舰船|快速修理|全部入浴|全部修理"))head.put(line);
            if(r.x<=116||r.x>=692||r.y<=130||r.y>=189||!r.text.matches("[0-9]{1,7}"))continue;
            int slot=-1;
            for(int j=0;j<3;j++)if(Math.abs(r.x-xs[j])<=48)slot=j;
            if(slot<0||values[slot]!=null||r.score<.84)throw new IllegalStateException("快修库存读数不清");
            values[slot]=line;
        }
        if(head.length()!=4)throw new IllegalStateException("请核对快修库存页");
        for(JSONObject v:values){
            if(v==null)throw new IllegalStateException("缺少快修库存读数");
            head.put(v);
        }
        return new JSONObject().put("width",w).put("height",h).put("lines",head);
    }
    private JSONObject readStock()throws Exception{
        try{return stock(page);}
        catch(IllegalStateException ex){
            // The green icon and count can be returned as one word. Re-read only
            // the digits to its right. A second frame must return the same count.
            String n=vision.strip(image,603,148,716,201,.89);
            if(n==null||!n.matches("[0-9]{1,6}"))throw ex;
            JSONObject corrected=new JSONObject(page.toString());
            JSONArray rows=corrected.getJSONArray("lines");
            for(int i=0;i<rows.length();i++){
                Row r=new Row(rows.getJSONObject(i),w,h);
                if(r.y>130&&r.y<189&&r.x>495&&r.x<707&&r.text.matches("[0-9]{1,7}"))throw ex;
            }
            rows.put(new JSONObject().put("text",n).put("score",.89).put("box",
                new JSONArray(new int[]{sx(546,w),sy(159,h),sx(128,w),sy(30,h)})));
            return stock(corrected);
        }
    }
    void inspectStock(JSONArray pages)throws Exception{
        try{
            device.stage("核对快修库存");
            fresh();step("port");step("dock");step("choose");
            String state=panel(page,image);
            if(state==null)diagnostics(page,image);
            if(!"empty".equals(state)&&!"normal".equals(state))
                throw new IllegalStateException("未确认快修库存页");
            JSONObject first=readStock();
            fresh();
            if(!state.equals(panel(page,image)))throw new IllegalStateException("受损名单已变化");
            JSONObject again=readStock();
            for(int i=4;i<7;i++){
                String before=first.getJSONArray("lines").getJSONObject(i).getString("text");
                if(!before.equals(again.getJSONArray("lines").getJSONObject(i).getString("text")))
                    throw new IllegalStateException("库存前后不一致，请重新识别");
            }
            pages.put(again);
            if(!"empty".equals(state))
                throw new IllegalStateException("已读到库存和受损舰船，停在名单页，没有提交修理");
            step("close");step("leaveRoom");
            if(lineup(page))step("leaveDock");
            if(inspection.action("quests",page)==null)throw new IllegalStateException("请核对是否回到母港");
        }finally{if(image!=null)image.recycle();}
    }
    private int waitMinutes;
    private long observedAt;
    static String dailyBath(boolean arranged,int minutes,long at){
        String result=arranged?"已安排自然入浴":"没有待入浴舰船";
        if(minutes<=0||minutes>2880)return result;
        java.text.SimpleDateFormat date=new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm",Locale.ROOT);
        date.setTimeZone(TimeZone.getTimeZone("GMT+08:00"));
        return (arranged?result:"浴场还有舰船")+
            "（最早约 "+date.format(new Date(at+minutes*60000L))+" 结束）";
    }
    String daily()throws Exception{
        boolean arranged=run();
        return dailyBath(arranged,waitMinutes,observedAt);
    }
    String rest()throws Exception{
        boolean arranged=run();
        return (arranged?"已安排自然入浴":"没有待入浴舰船")+
                (waitMinutes>0?"，最早约"+waitMinutes+"分钟结束":"")+"，未使用快修";
    }
    static int earliest(JSONObject image)throws Exception{
        List<Row> rows=parse(image,false);
        if(!idleRoom(rows))return 0;
        int best=0;
        for(Row r:rows){
            Matcher timer=TIMER.matcher(r.text);
            if(!timer.find()||r.score<.88||r.right<=238||r.right>=1170||r.y<=564||r.y>=756)continue;
            int hour=Integer.parseInt(timer.group(1)),min=Integer.parseInt(timer.group(2)),sec=Integer.parseInt(timer.group(3));
            if(min>=60||sec>=60)continue;
            int total=hour*60+min+(sec>0?1:0);
            if(total>0&&(best==0||total<best))best=total;
        }
        return best;
    }
    boolean run()throws Exception{
        try{
            device.stage("检查入浴");
            fresh();step("port");step("dock");
            List<JSONObject> prior=new ArrayList<>();
            prior.add(page);prior.add(step("choose"));
            String state=panel(page,image);
            for(int i=0;i<3&&state==null;i++){
                diagnostics(page,image);
                android.util.Log.i("LadyLexStatus","bath retry="+(i+1)+" rows="+page.getJSONArray("lines").length());
                if(!device.live())throw new IllegalStateException("浴场已中断");
                SystemClock.sleep(430);fresh();state=panel(page,image);
            }
            if("empty".equals(state))step("close");
            else if("normal".equals(state)){
                device.stage("自然入浴");
                JSONObject confirmed=step("natural");
                int expected=0;
                for(Row row:parse(confirmed,true))if(row.y>805&&row.text.contains("耗时"))expected++;
                for(JSONObject old:prior)expected=Math.min(expected,4-targets(old).size());
                if("empty".equals(panel(page,image)))step("close");
                for(int i=0;i<21;i++){
                    if(!idleRoom(parse(page,false)))throw new IllegalStateException("未核实自然修理，已停止");
                    if(eligible(prior,page).size()>=expected)break;
                    SystemClock.sleep(1350);fresh();
                }
                play(eligible(prior,page));
            }else throw new IllegalStateException("无法核实快修开关或受损名单，未提交修理");
            observedAt=System.currentTimeMillis();
            int first=earliest(page);
            if(first>0){
                fresh();int again=earliest(page);
                if(again>0&&again<=first&&first-again<=1)waitMinutes=first;
            }
            step("leaveRoom");
            if(lineup(page))step("leaveDock");
            if(inspection.action("quests",page)==null)throw new IllegalStateException("请核对是否回到母港");
            device.stage("浴场已检查");
            return "normal".equals(state);
        }finally{if(image!=null)image.recycle();}
    }
}
