package io.ladylex.assistant;

import android.graphics.Bitmap;
import android.graphics.Color;
import java.util.*;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Local OCR of ship-list rows only. Do not infer an open lock from the absence of gold. */
final class ShipCards {
    private static final Pattern BLOCK=Pattern.compile("是否|确定|确认|取消|立即|购买|钻石|加速|重置|强化素材|解除|快速修理|消费|支付|重连|公告|更换中");
    interface Read { JSONArray lines(Bitmap b)throws Exception; }
    private static final class Stats {
        int all,top,middle,bottom,noise,edge;
        void add(int x,int y){
            all++;
            if(y>=3&&y<12&&x>=7&&x<24)top++;
            if(y>=11&&y<17&&x>=6&&x<25)middle++;
            if(y>=18&&y<25&&x>=6&&x<25)bottom++;
            if(y<3)noise++;
            if(x<5||x>=26)edge++;
        }
        boolean valid(){return top>=13&&middle>=27&&bottom>=18&&noise<12&&edge<14;}
    }
    static String lock(int[] pixels,int offset,int stride){
        Stats gold=new Stats(),gray=new Stats();
        int dark=0;
        for(int y=0;y<27;y++)for(int x=0;x<34;x++){
            int color=pixels[offset+y*stride+x];
            int b=Color.blue(color),g=Color.green(color),r=Color.red(color);
            int min=Math.min(Math.min(b,g),r),max=Math.max(Math.max(b,g),r);
            if(r+g+b<282)dark++;
            if(r>190&&g>125&&b<104)gold.add(x,y);
            if(min>110&&max-min<35)gray.add(x,y);
        }
        if(dark<498)return "unknown";
        if(gold.all>=107&&gold.all<=225&&gray.all<12&&gold.valid())return "main";
        if(gray.all>=72&&gray.all<=204&&gold.all<6&&gray.valid())return "copy";
        return "unknown";
    }
    private static List<Integer> ends(Bitmap src){
        List<Integer> result=new ArrayList<>();
        int count=0,w=src.getWidth(),h=src.getHeight();
        int[] line=new int[w];
        for(int y=0;y<1035;y++){
            src.getPixels(line,0,w,0,y*h/1080,w,1);
            int good=0;
            for(int x=80;x<1550;x+=3){
                int rgb=line[x*w/1920],b=Color.blue(rgb),g=Color.green(rgb),r=Color.red(rgb);
                if(b>149&&g>80&&b-r>100&&g-r>45)good++;
            }
            if(good>490*.52){count++;continue;}
            if(count>=39&&count<=52&&y>250)result.add(y);
            count=0;
        }
        if(result.size()>2||result.size()==2&&Math.abs(result.get(1)-result.get(0)-431.5)>6.5)result.clear();
        return result;
    }

    // Match the status banner to this card only, in the same 1080p space as the name strip.
    private static String activity(JSONArray labels,int w,int h,int left,int end)throws Exception{
        String found=null;
        for(int i=0;i<labels.length();i++){
            JSONObject hit=labels.getJSONObject(i);
            String text=hit.getString("text");
            if(!Arrays.asList("远征中","修理中","入浴中","出征中").contains(text))continue;
            double score=hit.getDouble("score");
            if(score<.88||score>1)continue;
            JSONArray box=hit.getJSONArray("box");
            double x=box.getDouble(0)*1920/w,y=box.getDouble(1)*1080/h;
            double dx=box.getDouble(2)*1920/w,dy=box.getDouble(3)*1080/h;
            if(x<left||x+dx>left+190||y<0||y+dy>1080||dx<44||dx>168||dy<12||dy>65||
               Math.abs(x+dx/2-left-95)>28||Math.abs(y+dy/2-end+202)>23)continue;
            if(found!=null)return null;
            found=text;
        }
        return found;
    }

    static JSONArray read(Bitmap src,JSONArray labels,Read ocr)throws Exception{
        int w=src.getWidth(),h=src.getHeight();
        if(h<640||h>4320||Math.abs(w/(double)h-16.0/9)>.018)return null;
        Set<String> keys=new HashSet<>();
        for(int i=0;i<labels.length();i++){
            JSONObject r=labels.getJSONObject(i);
            String s=r.getString("text");
            if(BLOCK.matcher(s).find())return null;
            if(r.getDouble("score")>=.8)keys.add(s);
            if(r.getDouble("score")>=.8&&s.startsWith("选择舰船点击右侧星标"))keys.add("选择舰船");
        }
        if(!keys.containsAll(Arrays.asList("选择舰船","船坞容量","排列顺序","快速编队","显示切换","全部舰船")))return null;
        List<Integer> ends=ends(src);
        if(ends.isEmpty())return null;
        Bitmap sheet=Bitmap.createBitmap(1554,146*ends.size(),Bitmap.Config.ARGB_8888);
        JSONArray cards=new JSONArray();
        try{
            sheet.eraseColor(Color.BLACK);
            int[] band=new int[118*1920],line=new int[w];
            for(int i=0;i<ends.size();i++){
                for(int y=0;y<118;y++){
                    src.getPixels(line,0,w,0,(ends.get(i)-118+y)*h/1080,w,1);
                    for(int x=0;x<1920;x++)band[y*1920+x]=line[x*w/1920];
                }
                for(int j=0;j<7;j++){
                    int left=86+(int)Math.round(j*211.9),at=j*222+15;
                    cards.put(new JSONObject().put("lock",lock(band,1920*4+left+156,1920))
                        .put("activity",activity(labels,w,h,left,ends.get(i))));
                    sheet.setPixels(band,1920+left,1920,at,i*146+5,190,33);
                    sheet.setPixels(band,1920*36+left,1920,at,i*146+50,82,27);
                    sheet.setPixels(band,1920*74+left,1920,at,i*146+90,190,44);
                }
            }
            Set<String> observed=new HashSet<>();
            JSONArray hits=ocr.lines(sheet);
            for(int n=0;n<hits.length();n++){
                JSONObject hit=hits.getJSONObject(n);
                JSONArray box=hit.getJSONArray("box");
                int x=box.getInt(0),y=box.getInt(1),width=box.getInt(2),height=box.getInt(3);
                if(x<0||y<0||width<=0||height<=0||x+width>1554||y+height>sheet.getHeight()||hit.getDouble("score")<.6)continue;
                int row=(2*y+height)/292,col=(2*x+width)/444,slot=row*7+col;
                if(row>=ends.size()||col>6||x<col*222||x+width>(col+1)*222)continue;
                double cy=y+height/2.0-row*146;
                String field=cy>=2&&cy<42?"type":cy>=47&&cy<81?"level":cy>=86&&cy<=138?"name":"";
                if(field.isEmpty())continue;
                JSONObject target=cards.getJSONObject(slot);
                if(!observed.add(slot+"#"+field))target.remove(field);
                else target.put(field,new JSONObject().put("text",hit.getString("text")).put("score",hit.getDouble("score")));
            }
            return cards;
        }finally{sheet.recycle();}
    }
}
