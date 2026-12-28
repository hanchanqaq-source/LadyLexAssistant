package io.ladylex.assistant;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.File;
import java.util.*;
import org.json.JSONObject;

/** Normal ship construction only. The selected orange row is independent of the grey neighbouring digits. */
final class Factory {
    static final String LOW="030030060030";
    static String recipe(Context context,String name)throws Exception{
        if(name.isEmpty())return LOW;
        String file=Vision.read(context.getAssets().open("catalog.js"));
        JSONObject ships=new JSONObject(file.substring(file.indexOf("window.CATALOG=")+15,file.lastIndexOf(';'))).getJSONObject("buildable");
        if(!ships.has(name))throw new IllegalArgumentException("不在本机可建造列表");
        switch(ships.getJSONArray(name).getString(2)){
            case "low":return LOW;
            case "small":return "120030120030";
            case "medium":return "400030500201";
            case "large":return "500030600201";
            case "heavy":return "500030650201";
            case "carrier":return "500030600300";
            case "lightCarrier":return "300030300300";
            case "missile":return "301130301200";
            case "auxiliary":return "200030200030";
            default:throw new IllegalArgumentException("目标配方不明确");
        }
    }
    private static final int[] CENTRES={428,540,661,1170,1284,1403};
    static int x(int i){return CENTRES[i%6];}
    static int y(int i){return i<6?438:876;}
    static boolean low(String value){return LOW.equals(value);}
    static int wheel(String now,String goal){
        if(now==null||!now.matches("[0-9]{12}")||!goal.matches("[0-9]{12}"))
            throw new IllegalArgumentException("配方数字不清");
        for(int i=0;i<12;i+=3){
            // Raise the tens before dropping the hundreds to avoid implicit minimum-cost changes.
            if(goal.charAt(i)=='0'&&now.charAt(i+1)<'3'&&goal.charAt(i+1)>='3')return i+1;
            for(int j=i;j<i+3;j++)if(now.charAt(j)!=goal.charAt(j))return j;
        }
        return -1;
    }
    static int direction(String now,String goal,int i){
        int distance=(goal.charAt(i)-now.charAt(i)+10)%10;
        return distance==0?0:distance<=5?1:-1;
    }
    static boolean isolated(String before,String after,int i){
        if(before==null||after==null||!before.matches("[0-9]{12}")||!after.matches("[0-9]{12}")||i<0||i>=12)return false;
        for(int j=0;j<12;j++)if((before.charAt(j)==after.charAt(j))==(j==i))return false;
        return true;
    }
    static boolean changed(String before,String after,int i){
        if(!isolated(before,after,i))return false;
        int step=Math.abs(before.charAt(i)-after.charAt(i));
        return step==1||step==9;
    }
    static int[] resources(JSONObject p)throws Exception{
        List<Inspection.Line> rows=Daily.lines(p);
        rows.sort(Comparator.comparingDouble(r->r.y));
        int[] stock=new int[4];
        int n=0;
        double end=0,previous=0;
        String max="";
        boolean production=false;
        for(Inspection.Line row:rows){
            if(row.text.equals("资源产量")&&row.score>.84)production=true;
            if(!row.text.matches("[0-9]{1,7}[/／][1-9][0-9]{2,6}"))continue;
            String[] fields=row.text.split("[/／]");
            if(n>=4||row.score<.89||row.x<1130||row.x>1430||row.y<61||row.y>340)return null;
            double right=row.x+row.raw.getJSONArray("box").getDouble(2)*1920/p.getInt("width");
            if(n>0&&(row.y-previous<23||row.y-previous>98||Math.abs(right-end)>44||!fields[1].equals(max)))return null;
            previous=row.y;end=right;max=fields[1];stock[n++]=Integer.parseInt(fields[0]);
        }
        return n==4&&production?stock:null;
    }
    static boolean affordable(int[] stock,String wanted){
        if(stock==null||stock.length!=4||wanted==null||!wanted.matches("[0-9]{12}"))return false;
        for(int i=0;i<4;i++)if(stock[i]<Integer.parseInt(wanted.substring(3*i,3*i+3)))return false;
        return true;
    }
    final class Form {
        final JSONObject page;
        final String value;
        Form(Vision vision,Bitmap b,boolean strict,int[] before)throws Exception{
            page=vision.scan(b);
            if(!Factory.page(page)||room(page)<1||!buttons(b))throw new IllegalStateException("未确认船坞余量或正常建造按钮");
            value=read(vision,b,strict);
            if(value==null)throw new IllegalStateException("未认清全部配方数字，未建造");
            if(strict){
                for(int i=0;i<3;i++){
                    int x=1306+210*i;
                    JSONObject amount=vision.digits(b,x,107,x+144,172,true);
                    if(amount==null||!Integer.toString(before[i]).equals(amount.getString("text")))
                        throw new IllegalStateException("配方页"+new String[]{"图纸","快建","钻石"}[i]+"读数不一致，没有提交");
                }
            }
        }
    }
    Form readForm(Vision v,Vision.Device d,boolean strict,int[] before)throws Exception{
        if(!d.live())throw new IllegalStateException("已离开建造页");
        Bitmap b=d.frame();
        try{return new Form(v,b,strict,before);}finally{b.recycle();}
    }
    Form setFormula(Vision v,Vision.Device d,String goal,int[] before)throws Exception{
        Form f=readForm(v,d,false,before);
        int same=0,step=2;
        // A release near the edge of a wheel can be swallowed on high-density screens.
        // Keep the whole stroke inside its column, centred on the highlighted row.
        final int[] pixels={77,98,119,140,165};
        Map<String,Integer> visited=new HashMap<>();
        for(int n=0;n<=48;n++){
            int index=wheel(f.value,goal);
            if(index==-1){
                for(int j=0;j<2;j++){
                    f=readForm(v,d,true,before);
                    if(!goal.equals(f.value))throw new IllegalStateException("复核配方发生变化，未建造");
                }
                return f;
            }
            if(n==48||visited.merge(f.value,1,Integer::sum)>4)break;
            int w=f.page.getInt("width"),h=f.page.getInt("height");
            int x=Math.round(x(index)*w/1920f),y=Math.round(y(index)*h/1080f);
            int delta=direction(f.value,goal,index)*Math.round(pixels[step]*h/1080f);
            d.stage("核对配方 "+(index+1));
            if(!d.live()||!d.move(x,y+delta/2,x,y+delta/2-delta,540))throw new IllegalStateException("配方调整已暂停");
            android.os.SystemClock.sleep(640);
            Form next=readForm(v,d,false,before);
            if(!changed(f.value,next.value,index)){
                android.util.Log.i("LadyLexStatus","yard wheel "+index+" same="+f.value.equals(next.value)+
                    " delta="+(next.value.charAt(index)-f.value.charAt(index)));
                if(f.value.equals(next.value)){
                    if(++same>3)throw new IllegalStateException("配方滚轮没有移动，未提交");
                    step=step<4?step+1:2;
                }else{
                    if(!isolated(f.value,next.value,index))throw new IllegalStateException("相邻配方变化，没有提交");
                    // Re-scan after an inertial or wrap jump, never infer an intermediate digit.
                    Form stable=readForm(v,d,false,before);
                    if(!stable.value.equals(next.value))throw new IllegalStateException("配方滚轮仍在移动，未提交");
                    step=Math.max(0,step-1);same=0;
                }
            }else same=0;
            f=next;
        }
        throw new IllegalStateException("配方未能对齐，不提交");
    }
    static boolean page(JSONObject p)throws Exception{
        DailyPage q=new DailyPage(p);
        return q.plain()&&!q.has("快速建造|快建|立即完成|使用道具|使用建造|^批量$|领取奖励|获取道具|请点击")&&
            q.at("燃料",326,216)&&q.at("弹药",1068,216)&&q.at("钢材",324,651)&&q.at("铝材",1068,653)&&
            q.at("船坞容量",1632,222)&&q.at("建造预览",1624,585)&&q.at("建造日志",1622,698)&&
            q.count("批量建造")==1&&q.at("批量建造",1626,819)&&q.count("建造")==1&&
            q.only("建造",1624,913,1725,959)!=null;
    }
    static int room(JSONObject p)throws Exception{
        int space=-1;
        for(Inspection.Line line:Daily.lines(p)){
            if(line.x<1580||line.x>1730||line.y<255||line.y>310||!line.text.matches("[0-9]{1,5}[/／][1-9][0-9]{1,4}"))continue;
            if(space!=-1||line.score<.9)return -1;
            String[] n=line.text.split("[/／]");
            int max=Integer.parseInt(n[1]),used=Integer.parseInt(n[0]);
            if(max>9999||used>max)return -1;
            space=max-used;
        }
        return space;
    }
    static boolean buttons(Bitmap image){
        int total=0,batch=0,single=0;
        for(int a=1600;a<1835;a+=5)for(int b=-35;b<35;b+=4){
            int x=a*image.getWidth()/1920;
            int one=image.getPixel(x,(955+b)*image.getHeight()/1080);
            int many=image.getPixel(x,(850+b)*image.getHeight()/1080);
            total++;
            if((one&255)-((one>>16)&255)>80)single++;
            if(((many>>16)&255)-(many&255)>75&&((many>>8)&255)>145)batch++;
        }
        return single>total*.68&&batch>total*.58;
    }
    private static final class Ink {
        final int left,top,width,height;
        final boolean[] mask=new boolean[40*60];
        Ink(int[] pix,int w,int h){
            int x0=w,y0=h,x1=-1,y1=-1;
            boolean[] ink=new boolean[pix.length];
            for(int i=0;i<pix.length;i++){
                int r=(pix[i]>>16)&255,g=(pix[i]>>8)&255,b=pix[i]&255;
                if(r<=215||r-g<=42||g-b<=26)continue;
                int x=i%w,y=i/w;
                ink[i]=true;
                x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
            }
            left=x0;top=y0;width=x1-x0+1;height=y1-y0+1;
            if(width<=0||height<=0)return;
            for(int y=0;y<60;y++)for(int x=0;x<40;x++)
                mask[y*40+x]=ink[(y0+(2*y+1)*height/120)*w+x0+(2*x+1)*width/80];
        }
        int distance(Ink pattern){
            int n=0;
            for(int k=0;k<mask.length;k++)if(mask[k]!=pattern.mask[k])n++;
            return n;
        }
    }
    private final Ink[] refs=new Ink[10];
    static Bitmap template(Context c,int index)throws Exception{
        if(index<0||index>9)throw new IllegalArgumentException();
        File file=new File(Vision.resources(c),"image/建造/"+index+".png");
        Bitmap b=BitmapFactory.decodeFile(file.getAbsolutePath());
        if(b==null)throw new IllegalStateException("缺少建造识别资料");
        return b;
    }
    Factory(Context c)throws Exception{
        for(int d:new int[]{0,1,2,3,4,5,6,9}){
            Bitmap glyph=template(c,d);
            try{refs[d]=readMask(glyph,0,0,glyph.getWidth(),glyph.getHeight());}
            finally{glyph.recycle();}
        }
    }
    private static Ink readMask(Bitmap image,int x,int y,int w,int h){
        int[] px=new int[w*h];
        image.getPixels(px,0,w,x,y,w,h);
        return new Ink(px,w,h);
    }
    private int match(Ink pic){
        int best=2401,next=2401,digit=-1;
        for(int j=0;j<refs.length;j++){
            if(refs[j]==null)continue;
            int e=pic.distance(refs[j]);
            if(e<best){next=best;best=e;digit=j;}
            else if(e<next)next=e;
        }
        return best<=252&&next-best>=142?digit:-1;
    }
    String read(Vision vision,Bitmap b,boolean verify)throws Exception{
        float s=b.getHeight()/1080f;
        if(s<.59||s>4.0||Math.abs(b.getWidth()-1920*s)>10*s)return null;
        StringBuilder output=new StringBuilder();
        for(int k=0;k<12;k++){
            int left=Math.round((x(k)-51)*s),top=Math.round((y(k)-63)*s);
            int width=Math.round(102*s),height=Math.round(126*s);
            Ink pic=readMask(b,left,top,width,height);
            if(pic.width<40*s||pic.width>64*s||pic.height<72*s||pic.height>87*s||
                Math.abs(pic.left+pic.width/2f-51*s)>8*s||Math.abs(pic.top+pic.height/2f-63*s)>6*s)return null;
            int digit=match(pic);
            if(verify||digit<0){
                int pad=Math.round(s*10);
                Bitmap crop=Bitmap.createBitmap(b,left+pic.left-pad,top+pic.top-pad,pic.width+2*pad,pic.height+2*pad);
                int ocr;
                try{ocr=vision.figure(crop);}finally{crop.recycle();}
                if(digit<0&&!verify&&(ocr==7||ocr==8))digit=ocr;
                if(ocr<0||digit!=ocr){
                    android.util.Log.i("LadyLexStatus","yard digit disagreement position="+(k+1)+" final="+verify);
                    return null;
                }
            }
            if(digit<0)return null;
            output.append(digit);
        }
        return output.toString();
    }
}
