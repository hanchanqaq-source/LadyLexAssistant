package io.ladylex.assistant;

import android.app.Instrumentation;
import android.app.Activity;
import android.graphics.*;
import android.os.Bundle;
import org.json.JSONObject;

/** Synthetic tests run without an activity, accessibility service or connection to a game. */
public final class Check extends Instrumentation {
    @Override public void onCreate(Bundle args){start();}
    @Override public void onStart(){
        Bundle answer=new Bundle();
        try{
            final Bitmap image=Bitmap.createBitmap(1280,720,Bitmap.Config.ARGB_8888);
            Canvas c=new Canvas(image);c.drawColor(Color.rgb(17,40,72));
            Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.WHITE);p.setTextSize(31);
            String[] lines={"历史战役","驱逐改造核心 170","巡洋改造核心 23","战列改造核心 30","航母改造核心 40","潜艇改造核心 8"};
            for(int i=0;i<lines.length;i++)c.drawText(lines[i],88,76+i*82,p);
            final int[] inputs={0},stage={0};
            Vision.Device stub=new Vision.Device(){
                public boolean live(){return true;}
                public void stage(String name){stage[0]++;}
                public Bitmap frame(){return image.copy(Bitmap.Config.ARGB_8888,false);}
                public boolean move(int x,int y,int a,int b,int t){inputs[0]++;return true;}
            };
            try(Vision v=new Vision(getTargetContext(),stub)){
                JSONObject output=v.scan(image);
                answer.putString("ocr",output.getJSONArray("lines").toString());
                if(output.getJSONArray("lines").length()<5||!output.toString().contains("潜艇"))throw new AssertionError("missing Chinese OCR");
                if(v.port()||inputs[0]!=0)throw new AssertionError("unsafe preflight");
                p.setTextSize(32);
                c.drawText("出征",1201,694,p);
                if(!v.port()||inputs[0]!=0)throw new AssertionError("missing port");
                JSONObject plan=new JSONObject("{\"items\":[{\"kind\":\"map\",\"code\":\"3-4\",\"count\":2,\"nodes\":1,\"detour\":false,\"fleet\":1,\"formation\":\"单纵阵\"}],\"exitGame\":false}");
                Jobs.Job j=Jobs.compile(getTargetContext(),plan).get(0);
                if(j.pipe.getJSONObject("战斗次数").getInt("max_hit")!=2)throw new AssertionError("plan");
                plan.getJSONArray("items").getJSONObject(0).put("nodes",2);
                plan.put("rotation",new JSONObject("{\"fleets\":[1,3],\"startAt\":0,\"until\":1798260000000}"));
                java.util.List<Jobs.Job> rotation=Jobs.compile(getTargetContext(),plan);
                if(rotation.size()!=2||rotation.get(1).pipe.getJSONObject("战斗次数").getInt("max_hit")!=1||
                    rotation.get(0).pipe.toString().equals(rotation.get(1).pipe.toString()))throw new AssertionError("rotation");
                plan.getJSONObject("rotation").put("fleets",new org.json.JSONArray("[1,1]"));
                boolean invalid=false;
                try{Jobs.compile(getTargetContext(),plan);}catch(IllegalArgumentException expected){invalid=true;}
                if(!invalid)throw new AssertionError("duplicate team");
                String unit="{\"%s\":{\"recognition\":\"DirectHit\",\"action\":\"Click\",\"target\":[210,290,1,1],\"next\":[],\"post_delay\":0}}";
                v.execute(new Jobs.Job("claim","自检点击",new JSONObject(String.format(unit,"自检点击"))));
                if(inputs[0]!=1||stage[0]!=1)throw new AssertionError("callback "+inputs[0]+" "+stage[0]);
                boolean denied=false;
                try{v.execute(new Jobs.Job("decisive","决战修理舰船",new JSONObject(String.format(unit,"决战修理舰船"))));}
                catch(IllegalStateException expected){denied=true;}
                if(!denied||inputs[0]!=1)throw new AssertionError("unbudgeted repair");
                answer.putString("checks","Chinese OCR, negative and positive offline preflight, map 3-4, synthetic tap, zero real inputs, repair budget");
            }
            try(Vision v=new Vision(getTargetContext(),null)){
                java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
                image.compress(Bitmap.CompressFormat.PNG,100,bytes);
                Bitmap decoded=Pictures.decode(new java.io.ByteArrayInputStream(bytes.toByteArray()));
                if(v.scan(decoded).getJSONArray("lines").length()<5)throw new AssertionError("offline mode");
                decoded.recycle();
                boolean rejected=false;
                try{Pictures.decode(new java.io.ByteArrayInputStream(new byte[100]));}catch(java.io.IOException ok){rejected=true;}
                if(!rejected)throw new AssertionError("accepted an invalid image");
            }
            try(Vision v=new Vision(getTargetContext(),stub,1)){
                if(!v.port())throw new AssertionError("port");
                String key="决战大破修理BOSS4";
                Jobs.Job j=new Jobs.Job("decisive",key,new JSONObject("{\""+key+"\":{\"recognition\":\"DirectHit\",\"action\":\"Click\",\"target\":[210,290,1,1],\"next\":[],\"post_delay\":0}}"));
                v.execute(j);
                boolean denied=false;
                try{v.execute(j);}catch(IllegalStateException ok){denied=true;}
                if(!denied||inputs[0]!=2)throw new AssertionError("cap");
            }
            image.recycle();finish(Activity.RESULT_OK,answer);
        }catch(Throwable e){
            answer.putString("diagnostic",android.util.Log.getStackTraceString(e).substring(0,Math.min(950,android.util.Log.getStackTraceString(e).length())));
            finish(Activity.RESULT_CANCELED,answer);
        }
    }
}
