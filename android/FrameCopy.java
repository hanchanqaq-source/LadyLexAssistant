package io.ladylex.assistant;

import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.media.Image;
import java.nio.ByteBuffer;

/** Make one private copy of an RGBA frame. Ignore padding and release the image at the call site. */
final class FrameCopy {
    static Bitmap read(Image image,int w,int h){
        if(image.getWidth()!=w||image.getHeight()!=h||image.getFormat()!=PixelFormat.RGBA_8888||
           image.getPlanes().length!=1)throw new IllegalStateException("共享画面大小改变");
        Image.Plane p=image.getPlanes()[0];
        return unpack(p.getBuffer(),w,h,p.getRowStride(),p.getPixelStride());
    }
    static Bitmap unpack(ByteBuffer data,int w,int h,int row,int pixel){
        if(w<16||h<16||(long)w*h>6000000L||pixel!=4||row<w*4||
           data.remaining()<(long)(h-1)*row+w*4)throw new IllegalStateException("系统截图格式不支持");
        if(row!=w*4){
            ByteBuffer packed=ByteBuffer.allocateDirect(w*h*4);
            int first=data.position();
            for(int j=0;j<h;j++){
                data.limit(first+j*row+w*4).position(first+j*row);
                packed.put(data);
            }
            packed.flip();data=packed;
        }
        Bitmap out=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
        out.copyPixelsFromBuffer(data);out.setHasAlpha(false);
        return out;
    }
}
