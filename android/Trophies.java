package io.ladylex.assistant;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.SystemClock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Check fixed currency icons in the equipment tab without keeping pixels. */
final class Trophies {
    private static final String[] TABS={"全部","装备","换装","舰船","其他"};
    private static final Pattern BLOCK=Pattern.compile("购买|确认|支付|是否|取消|确定|不足|充值|立即兑换|兑换数量|钻石|重置|使用道具|刷新|已选择");
    private enum Chip { TROPHY, MEDAL, UNKNOWN }
    private static Chip chip(Bitmap image,int x,int y,boolean price){
        int w=image.getWidth(),h=image.getHeight(),dx=price?57:54,dy=price?45:47;
        int red=0,dark=0,blue=0,gold=0;
        for(int v=y;v<y+dy;v++)for(int u=x;u<x+dx;u++){
            int pixel=image.getPixel(u*w/1920,v*h/1080);
            int r=Color.red(pixel),g=Color.green(pixel),b=Color.blue(pixel);
            if(r>g+22&&r>b+10)red++;
            if(r<25&&b<53&&g<30)dark++;
            if(b>160&&g>91&&r<102)blue++;
            if(r>165&&g>130&&b<100)gold++;
        }
        if(price?blue<940||blue>1999:blue>=220)return Chip.UNKNOWN;
        if(red>=8&&red<=125&&dark>=210&&dark<=760&&gold<45)return Chip.TROPHY;
        if(red>=100&&red<=295&&dark<90&&gold>=14&&gold<=115)return Chip.MEDAL;
        return Chip.UNKNOWN;
    }
    static JSONObject read(Bitmap image,JSONArray lines)throws Exception{
        int w=image.getWidth(),h=image.getHeight();
        if(h<640||Math.abs((double)w/h-16./9)>.018)return null;
        Set<String> seen=new HashSet<>();
        int[] rows=new int[5],centers=new int[5];
        int count=0;
        for(int i=0;i<lines.length();i++){
            JSONObject hit=lines.getJSONObject(i);
            String label=hit.optString("text","");
            if(BLOCK.matcher(label).find())return null;
            JSONArray box=hit.getJSONArray("box");
            int x=box.getInt(0),y=box.getInt(1),dx=box.getInt(2),dy=box.getInt(3);
            if(x<0||y<0||dx<=0||dy<=0||dx>w-x||dy>h-y)continue;
            double left=x*1920./w,cy=(y+dy*.5)*1080./h;
            if(hit.optDouble("score",0)>=.83){
                for(int j=0;j<TABS.length;j++)if(label.equals(TABS[j])&&Math.abs(left-300-j*248)<62&&cy<99)seen.add(label);
                if(label.equals("类型")&&Math.abs(left-790)<65&&Math.abs(cy-154)<32)seen.add(label);
            }
            if(left>1610&&left<1764&&cy>=310&&cy<=1004&&label.matches("[1-9][0-9]{0,4}")){
                if(count>=5)return null;
                rows[count]=y+dy/2;
                centers[count++]=(int)cy;
            }
        }
        if(seen.size()!=6)return null;
        JSONArray prices=new JSONArray(),medals=new JSONArray();
        for(int i=0;i<count;i++){
            Chip kind=chip(image,1542,centers[i]-22,true);
            if(kind==Chip.TROPHY)prices.put(rows[i]);
            if(kind==Chip.MEDAL)medals.put(rows[i]);
        }
        JSONObject out=new JSONObject().put("balance",chip(image,1610,129,false)==Chip.TROPHY).put("prices",prices);
        boolean left=chip(image,1406,129,false)==Chip.MEDAL;
        if(left||medals.length()>0)out.put("medals",new JSONObject().put("balance",left).put("prices",medals));
        return out;
    }
    static final class Station {
        final int width,height,position;
        final String balance;
        final ArrayList<String> key=new ArrayList<>();
        final JSONObject page;
        Station(Bitmap b,int top,String wallet,JSONObject marks,JSONArray lines)throws Exception{
            width=b.getWidth();height=b.getHeight();position=top;balance=wallet;
            page=new JSONObject().put("width",width).put("height",height).put("lines",lines)
                .put("loot",marks).put("shelf",true);
            for(int i=0;i<lines.length();i++){
                JSONObject hit=lines.getJSONObject(i);
                JSONArray box=hit.getJSONArray("box");
                key.add(hit.getString("text")+"/"+box.getInt(0)+"/"+box.getInt(1));
            }
            Collections.sort(key);
            key.add(marks.toString());
        }
        boolean follows(Station old){
            return width==old.width&&height==old.height&&balance.equals(old.balance)&&position>=old.position&&position-old.position<=5;
        }
        boolean same(Station old){
            return follows(old)&&position==old.position&&key.equals(old.key);
        }
    }
    private static int blue(Bitmap b,int x1,int y1,int x2,int y2){
        int sum=0,n=0;
        for(int v=y1;v<y2;v+=2)for(int u=x1;u<x2;u+=3){
            sum+=Color.blue(b.getPixel(u*b.getWidth()/1920,v*b.getHeight()/1080));n++;
        }
        return sum/n;
    }
    static Station station(Bitmap image,JSONObject data)throws Exception{
        int w=image.getWidth(),h=image.getHeight();
        JSONObject loot=data.optJSONObject("loot"),medals=loot==null?null:loot.optJSONObject("medals");
        if(medals==null||!loot.optBoolean("balance")||!medals.optBoolean("balance")||
           data.optInt("width")!=w||data.optInt("height")!=h||h<640||Math.abs((double)w/h-16./9)>.018)return null;
        int count=loot.getJSONArray("prices").length()+medals.getJSONArray("prices").length();
        if(count<2||count>5||blue(image,506,27,695,71)<=150||blue(image,245,19,435,80)>=155)return null;
        int first=-1,last=0,white=0;
        for(int y=188;y<=1050;y++){
            int px=image.getPixel(1834*w/1920,y*h/1080);
            if(Color.blue(px)>213&&Color.green(px)>213&&Color.red(px)>213){
                white++;if(first<0)first=y;last=y;
            }
        }
        if(white<55||white>86||last-first>90)return null;
        JSONArray hits=data.getJSONArray("lines"),keep=new JSONArray();
        int limits=0;
        String wallet=null,other=null;
        for(int i=0;i<hits.length();i++){
            JSONObject row=hits.getJSONObject(i);
            String t=row.getString("text");
            if(BLOCK.matcher(t).find())return null;
            JSONArray box=row.getJSONArray("box");
            double x=box.getInt(0)*1920./w,y=(box.getInt(1)+.5*box.getInt(3))*1080./h;
            if(x>1588&&x<1710&&Math.abs(y-154)<32&&row.optDouble("score",0)>=.84&&t.matches("0|[1-9][0-9]{0,5}")){
                if(wallet!=null)return null;
                wallet=t;
            }
            if(x>1388&&x<1510&&Math.abs(y-154)<32&&t.matches("[0-9]{1,6}")){
                if(other!=null)return null;
                other=Integer.toString(Integer.parseInt(t));
            }
            if(x>645&&x<766&&y>220&&y<1010&&t.matches("剩[余餘][0-9]{1,3}次[兑兌][换換]"))limits++;
            if(y<99&&t.matches("全部|装备|换装|舰船|其他")||
                y>120&&y<193&&(t.equals("类型")||x>1380&&t.matches("[0-9]+"))||
                y>210&&y<1018&&(x>642&&x<1458||x>1610&&x<1764&&t.matches("[0-9]+")))keep.put(row);
        }
        if(wallet==null||other==null||limits<2||keep.length()>38)return null;
        return new Station(image,first,wallet+"/"+other,loot,keep);
    }
    private static Station capture(Vision v,Vision.Device d)throws Exception{
        if(!d.live())return null;
        Bitmap image=d.frame();
        try{
            JSONObject page=v.scan(image);
            return d.live()?station(image,page):null;
        }finally{image.recycle();}
    }
    static String inspect(Vision v,Vision.Device device,JSONArray pages)throws Exception{
        Station previous=null;
        while(device.live()&&pages.length()<280){
            Station a=capture(v,device);
            if(a==null)return "请打开战利品装备页，保持全屏并关闭遮挡";
            if(previous!=null&&!a.follows(previous))return "余额、尺寸或滚动位置异常，已停止核价";
            Station b=capture(v,device);
            if(b==null||!b.same(a))return "画面未稳定，已停止核价";
            if(previous!=null&&b.same(previous))return "列表不再移动，请核对最后一页";
            pages.put(b.page);
            device.stage("核价第"+pages.length()+"页");
            if(pages.length()>=280)break;
            int x=1230*b.width/1920;
            if(!device.live()||!device.move(x,876*b.height/1080,x,602*b.height/1080,1180))return "翻页被中断";
            previous=b;
            SystemClock.sleep(1960);
        }
        return pages.length()>=280?"达到 280 页上限，请核对最后一页":"连续核价已停止";
    }
}
