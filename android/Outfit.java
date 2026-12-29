package io.ladylex.assistant;

import android.graphics.Bitmap;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Read the ship's current equipment. Never touches a slot, lock, or remove button. */
final class Outfit {
    static boolean matches(JSONObject page,String name)throws Exception{
        DailyPage p=new DailyPage(page);
        if(!p.plain()||p.has("卸下|选择装备|更换装备|装备仓库|解除|拆卸|选择舰船|装备详情"))return false;
        boolean current=false;
        for(Inspection.Line r:p.rows)
            if(r.text.matches(".{0,18}当前装备.{0,2}")&&r.score>.78&&r.x>1410&&r.x<1840&&Math.abs(r.y-219)<41)current=true;
        String[][] attrs={{"耐久","装甲","回避","搭载","航速","射程"},{"火力","鱼雷","对空","对潜","索敌","幸运"}};
        int matches=0;
        for(int i=0;i<2;i++)for(int j=0;j<6;j++)
            if(p.at(attrs[i][j],1472+218*i,756+43*j))matches++;
        boolean badge=false;
        for(Inspection.Line r:p.rows)if(r.score>.85&&r.x>1160&&r.x<1440&&r.y>122&&r.y<193&&
                r.text.matches(".*(号舰|方案|工程|型|级).*|[A-Za-z]{1,3}[-－]?[0-9]{1,4}"))badge=true;
        if(matches<3||!current&&!(badge&&matches>=9))return false;
        String top=null;
        for(Inspection.Line r:p.rows)if(r.x>=1140&&r.x<1375&&r.y>19&&r.y<104&&r.score>=.84){
            if(top!=null)return false;
            top=r.text;
        }
        return top!=null&&(name==null||normalize(top).equals(normalize(name)));
    }
    private static String normalize(String label){
        String text=java.text.Normalizer.normalize(label,java.text.Normalizer.Form.NFKC).toUpperCase(Locale.ROOT).replaceAll("[.·－‐‑–—-]","");
        return "大鳳".equals(text)?"大凤":text;
    }
    static void diagnostics(JSONObject page)throws Exception{
        DailyPage p=new DailyPage(page);
        int n=0;
        for(Inspection.Line r:p.rows)if(r.x>1100&&r.y>710&&r.text.matches("耐久|装甲|回避|搭载|航速|射程|火力|鱼雷|对空|对潜|索敌|幸运"))n++;
        if(n>=3||p.has("当前装备"))android.util.Log.i("LadyLexStatus","outfit stats="+n+" current="+p.has("当前装备")+
            " plain="+p.plain()+" hp="+p.at("耐久",1472,756)+" fp="+p.at("火力",1690,756)+" top="+
            p.rows.stream().filter(r->r.x>=1140&&r.x<1375&&r.y>19&&r.y<104&&r.score>=.84).count());
    }
    static boolean blue(Bitmap b,int j){
        int x=1176+183*j,w=b.getWidth(),h=b.getHeight();
        int n=0,yes=0;
        for(int y=574;y<591;y+=3)for(int i=x+4;i<x+140;i+=4){
            int p=b.getPixel(i*w/1920,y*h/1080);
            if((p&255)>181&&(p&255)-((p>>16)&255)>85&&((p>>8)&255)>107)yes++;
            n++;
        }
        return yes*10>6*n;
    }
    static JSONArray observe(JSONObject page,Bitmap b,Vision vision)throws Exception{
        DailyPage p=new DailyPage(page);
        JSONArray out=new JSONArray();
        for(int j=0;j<4;j++){
            int left=1176+183*j;
            JSONObject slot=new JSONObject().put("on",blue(b,j));
            JSONArray stats=new JSONArray();
            String[] names={"","",""},values={"","",""};
            for(Inspection.Line r:p.rows){
                if(r.x<left-12||r.x>=left+153||r.score<.78||r.text.length()>26)continue;
                if(r.y>=377&&r.y<=407&&r.score>=.88)slot.put("name",r.text);
                int line=(int)Math.round((r.y-435)/43);
                if(line>=0&&line<=2&&r.y>418&&r.y<558){
                    if(r.text.matches("火力|对空|命中|射程|装甲|回避|鱼雷|对潜|索敌|轰炸|幸运|耐久|航速"))names[line]=r.text;
                    if(r.text.matches("[+＋−-]?[0-9]{1,3}|超长|长|中|短")&&r.x>left+42)values[line]=r.text;
                }
                if(r.y>418&&r.y<558&&r.text.matches(".*(火力|对空|命中|射程|装甲|回避|鱼雷|对潜|索敌|轰炸|幸运|耐久|航速|[+＋−-][0-9]+).*"))stats.put(r.text);
            }
            for(int i=0;i<3;i++)if(!names[i].isEmpty()&&!values[i].isEmpty())stats.put(names[i]+values[i]);
            if(slot.getBoolean("on")){
                String word=vision.strip(b,left,386,left+148,422,.73);
                if(word!=null)slot.put("caption",word);
                if(stats.length()<2){
                    for(int i=0;i<3;i++){
                        String stat=vision.strip(b,left,432+43*i,left+147,469+43*i,.81);
                        if(stat!=null)stats.put(stat);
                    }
                }
            }
            out.put(slot.put("stats",stats));
        }
        return out;
    }
}
