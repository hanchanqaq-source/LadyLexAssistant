package io.ladylex.assistant;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** One transient content grant per image. No paths, media library permission or disk cache. */
final class Pictures {
    static Bitmap open(ContentResolver resolver,Uri uri)throws Exception{
        if(uri==null||!"content".equals(uri.getScheme()))throw new IOException("请从相册选择图片");
        try(InputStream in=resolver.openInputStream(uri)){return decode(in);}
    }
    static Bitmap decode(InputStream in)throws Exception{
        if(in==null)throw new IOException("没有收到截图");
        ByteArrayOutputStream packed=new ByteArrayOutputStream();
        byte[] bytes=new byte[32768];
        for(int count;(count=in.read(bytes))>0;){
            if(packed.size()+count>16*1024*1024)throw new IOException("单张截图需小于 16 MB");
            packed.write(bytes,0,count);
        }
        byte[] data=packed.toByteArray();
        BitmapFactory.Options o=new BitmapFactory.Options();
        o.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(data,0,data.length,o);
        int w=o.outWidth,h=o.outHeight;
        if(w<160||h<120||w>12000||h>12000||!String.valueOf(o.outMimeType).matches("image/(jpeg|png|webp)"))
            throw new IOException("请选择清晰的 PNG、JPEG 或 WebP 游戏截图");
        o.inJustDecodeBounds=false;
        o.inSampleSize=1;o.inPreferredConfig=Bitmap.Config.ARGB_8888;
        while((long)w*h/o.inSampleSize/o.inSampleSize>4000000||Math.max(w,h)/o.inSampleSize>3200)o.inSampleSize*=2;
        Bitmap b=BitmapFactory.decodeByteArray(data,0,data.length,o);
        if(b==null)throw new IOException("无法解码截图");
        return b;
    }
}
