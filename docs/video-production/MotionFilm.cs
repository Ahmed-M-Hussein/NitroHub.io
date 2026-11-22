using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;

public class MotionFilm
{
    const int W=1920,H=1080,FPS=24;
    static readonly Color Ink=Color.FromArgb(10,14,23), Paper=Color.FromArgb(241,244,247), Lime=Color.FromArgb(216,255,108), Purple=Color.FromArgb(178,163,255), Muted=Color.FromArgb(135,148,165);
    static Image home,queue,ai,profiles,setup;
    static Graphics g;
    static double time;
    static float Ease(double x) { x=Math.Clamp(x,0,1);return (float)(1-Math.Pow(1-x,3)); }
    static float In(double delay,double length=.7) {return Ease((time-delay)/length);}
    static float Lerp(float a,float b,float p) {return a+(b-a)*p;}
    static Color Alpha(Color c,float a) {return Color.FromArgb((int)(Math.Clamp(a,0,1)*255),c);}
    static void Rect(float x,float y,float w,float h,Color c) {using(var b=new SolidBrush(c))g.FillRectangle(b,x,y,w,h);}
    static GraphicsPath Round(float x,float y,float w,float h,float r) {
        var p=new GraphicsPath();p.AddArc(x,y,r*2,r*2,180,90);p.AddArc(x+w-r*2,y,r*2,r*2,270,90);p.AddArc(x+w-r*2,y+h-r*2,r*2,r*2,0,90);p.AddArc(x,y+h-r*2,r*2,r*2,90,90);p.CloseFigure();return p;
    }
    static void Panel(float x,float y,float w,float h,Color c,float r=24) {using(var p=Round(x,y,w,h,r))using(var b=new SolidBrush(c))g.FillPath(b,p);}
    static void Line(float x,float y,float xx,float yy,Color c,float width=2) {using(var p=new Pen(c,width)){p.StartCap=LineCap.Round;p.EndCap=LineCap.Round;g.DrawLine(p,x,y,xx,yy);}}
    static void Text(string s,float size,float x,float y,Color c,bool bold=false) {using(var f=new Font("Segoe UI",size,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel))using(var b=new SolidBrush(c))g.DrawString(s,f,b,x,y,StringFormat.GenericTypographic);}
    static void Label(string s,float x,float y,Color c) {Text(s,22,x,y,c,true);}
    static void Head(string s,float x,float y,float size,double delay,Color c) {
        float p=In(delay);var st=g.Save();g.SetClip(new RectangleF(x-5,y-5,1750,size*1.4f));Text(s,size,x,y+90*(1-p),Alpha(c,p),true);g.Restore(st);
    }
    static void Circle(float x,float y,float radius,Color c,float width=2) {if(radius<=0)return;using(var p=new Pen(c,width))g.DrawEllipse(p,x-radius,y-radius,radius*2,radius*2);}
    static void Tap(float x,float y,double when) {
        double a=time-when;if(a<0||a>1.1)return;float p=(float)(a/1.1);Circle(x,y,15+65*p,Alpha(Lime,1-p),4);Circle(x,y,5+28*p,Alpha(Paper,1-p),2);
        using(var b=new SolidBrush(Alpha(Lime,1-p)))g.FillEllipse(b,x-5,y-5,10,10);
    }
    static void Pill(string s,float x,float y,float w,Color c,float p) {Panel(x,y+45*(1-p),w,64,Alpha(c,p),32);Text(s,25,x+25,y+15+45*(1-p),Alpha(Ink,p),true);}
    static void Shot(Image im,Rectangle src,float x,float y,float w,float h,float p,bool frame=true) {
        if(p<=0)return;
        float scale=Math.Min(w/src.Width,h/src.Height),nw=src.Width*scale,nh=src.Height*scale;
        x+=(w-nw)/2;y+=(h-nh)/2;w=nw;h=nh;
        float yy=y+65*(1-p);
        if(frame){Panel(x+10,yy+22,w,h,Color.FromArgb(100,0,0,0),22);Panel(x-12,yy-12,w+24,h+24,Color.FromArgb(39,48,64),26);}
        using(var clip=Round(x,yy,w,h,15)){var state=g.Save();g.SetClip(clip);g.DrawImage(im,new RectangleF(x,yy,w,h),src,GraphicsUnit.Pixel);g.Restore(state);}
    }
    static Rectangle HomeCrop=new Rectangle(0,100,1100,890), QueueCrop=new Rectangle(350,285,740,640), AiCrop=new Rectangle(360,110,730,810), ProfileCrop=new Rectangle(280,150,1080,430);
    static void Base(int scene,int globalFrame) {
        g.Clear(Ink);
        // Slow grid drift and orbital marks establish motion without obscuring screenshots.
        float drift=(float)(time*9%80);
        for(int x=-80;x<W+80;x+=80)Line(x+drift,0,x+drift,H,Color.FromArgb(8,180,194,214),1);
        for(int y=0;y<H;y+=80)Line(0,y,W,y,Color.FromArgb(8,180,194,214),1);
        Circle(1790,90,200+(float)Math.Sin(time*.5)*30,Color.FromArgb(20,178,163,255));
        Label("NITROHUB",76,45,Paper);Label("MAKE ROOM TO BUILD",1440,45,Muted);
        Text((scene+1).ToString("00")+" / 10",19,76,1010,Muted);
        Rect(0,1074,W*(globalFrame/(90f*FPS)),6,Lime);
    }
    static void Scene0() {
        // A loop of real product windows crosses behind the opening kinetic typography.
        float shift=(float)(Math.Sin(time*1.5)*80);
        Shot(home,HomeCrop,1150+shift,270,560,455,In(.1),true);
        Shot(profiles,ProfileCrop,1130-shift,650,600,240,In(.35),true);
        float veil=.78f;Rect(0,100,1100,840,Alpha(Ink,veil));
        Head("YOU CAME",76,190,118,.1,Paper);Head("HERE TO",76,325,118,.35,Paper);Head("BUILD.",76,460,166,.7,Lime);
        if(time<4.5){Pill("SWITCH",92,735,195,Purple,In(1.7));Pill("REPEAT",305,735,195,Purple,In(2.2));Pill("LOSE CONTEXT",518,735,280,Purple,In(2.7));}
        else {Head("Not to keep switching.",92,750,51,4.5,Paper);Line(92,836,92+670*In(4.7),836,Lime,5);}
    }
    static void Scene1() {
        float p=In(.3);Head("MEET",76,170,92,.05,Paper);Head("NITROHUB.",76,280,142,.25,Lime);
        Head("Your iPad. Your control space.",82,470,43,.6,Paper);
        Pill("Mac",85,590,145,Purple,In(.9));Pill("Windows",248,590,190,Purple,In(1.05));
        float scale=1+.018f*(float)Math.Sin(time*.6);float ww=680*scale,hh=550*scale;
        Shot(home,HomeCrop,1110-(ww-680)/2,235-(hh-550)/2,ww,hh,p);
        Label("ACTUAL IPAD SCREEN",1120,840,Muted);Tap(1230,350,2.3);
        Line(440,625,1000*In(1.1),625,Lime,3);
    }
    static void Scene2() {
        Head("YOUR TOOLS.",76,145,110,.1,Paper);Head("WITHIN REACH.",76,270,110,.3,Lime);
        float x=280+60*(1-In(.6));Shot(profiles,ProfileCrop,x,500,1370,545,In(.65));
        // Labels describe the developer's tools; source screen pixels stay intact.
        Pill("Editor",90,425,170,Purple,In(1));Pill("Browser",280,425,200,Purple,In(1.3));Pill("Team",500,425,160,Purple,In(1.6));Pill("Controls",680,425,210,Lime,In(1.9));
        Tap(380,829,3);Tap(580,829,5);Tap(1185,830,7);
        if(time>5.8){var p=In(5.8);Panel(1430,185,360,185,Alpha(Lime,p));Text("LESS HUNTING.\nMORE DOING.",37,1460,218,Alpha(Ink,p),true);}
    }
    static void Scene3() {
        Head("BUILT AROUND",76,145,108,.1,Paper);Head("YOUR WORK.",76,270,108,.3,Purple);
        Shot(setup,new Rectangle(400,60,1180,1020),1030,450,730,500,In(.6));
        string[] names={"CODE","REVIEW","COMMUNICATE","CREATE"};
        for(int i=0;i<4;i++){
            float p=In(.8+i*.35);float x=90+25*i+40*(float)Math.Sin(time*.5+i);
            bool active=(int)(Math.Max(0,time-2)/1.5)%4==i;
            Panel(x,490+i*105,700,85,active?Lime:Color.FromArgb(29,38,53),22);
            Text(names[i],35,x+28,510+i*105,active?Ink:Paper,true);
            Text("0"+(i+1),26,x+615,515+i*105,active?Ink:Muted);
            Line(x+680,532+i*105,990,600+i*48,Alpha(Purple,p),2);
        }
    }
    static void Scene4() {
        Head("ONE TAP.",76,135,128,.1,Lime);Head("A CLEAR SEQUENCE.",76,285,86,.35,Paper);
        Shot(home,HomeCrop,90,460,590,478,In(.6));Tap(165,555,2);Tap(165,555,5.7);
        Label("WORKFLOW SEQUENCE",825,470,Muted);
        string[] steps={"01   TYPECHECK","02   TEST","03   BUILD"};
        for(int i=0;i<3;i++){
            float p=In(1+i*.7);float y=550+i*126;Panel(820+80*(1-p),y,900,90,Color.FromArgb(29,38,53),20);
            Text(steps[i],37,850+80*(1-p),y+22,Alpha(Paper,p),true);
            if(i<2)Line(865,y+92,865,y+120,Alpha(Purple,p),3);
            float phase=(float)((time-2-i*.8)%4);if(phase>=0&&phase<1)Rect(820,y,900*phase,4,Lime);
        }
        float travel=(float)((time*.24)%1);Circle(780,530+360*travel,9,Lime,6);
    }
    static void Scene5() {
        Head("KEEP THE",76,155,117,.1,Paper);Head("BIGGER PICTURE.",76,290,105,.35,Lime);
        Shot(queue,QueueCrop,1090,180,680,590,In(.5));
        string[] labels={"WAITING","RUNNING","NEEDS ATTENTION"};
        for(int i=0;i<3;i++){
            float p=In(.9+i*.4);float y=510+i*120;Circle(110,y+26,13,Alpha(i==1?Lime:Purple,p),4);
            Text(labels[i],38,150,y,Alpha(Paper,p),true);
            Line(150,y+64,150+650*p,y+64,Alpha(Muted,.3f),2);
        }
        Tap(1220,420,3);Tap(1320,520,6);
        Label("ACTUAL QUEUE CAPTURE",1110,840,Muted);
    }
    static void Scene6() {
        Head("WORK MOVES.",76,145,117,.1,Paper);Head("YOUR FILES FOLLOW.",76,280,105,.35,Lime);
        float[] xs={110,750,1390};string[] names={"Mac","iPad","Windows"};
        for(int i=0;i<3;i++){
            float p=In(.8+i*.2);float y=540+80*(1-p);Panel(xs[i],y,400,250,Color.FromArgb(26,36,51),28);
            using(var pen=new Pen(Alpha(Purple,p),3))g.DrawRectangle(pen,xs[i]+32,y+30,336,160);
            Text(names[i],34,xs[i]+32,y+205,Paper,true);
        }
        for(int i=0;i<2;i++){
            Line(xs[i]+410,655,xs[i+1]-10,655,Alpha(Muted,.5f),3);
            for(int j=0;j<3;j++){
                float p=(float)((time*.5+j*.333)%1);float x=Lerp(xs[i]+420,xs[i+1]-25,p);
                Panel(x,630,35,48,Lime,6);Line(x+8,643,x+25,643,Ink,2);Line(x+8,654,x+25,654,Ink,2);
            }
        }
        Pill("SOURCE",185,855,240,Purple,In(1.3));Pill("THROUGH YOUR TABLET",785,855,345,Lime,In(1.6));Pill("DESTINATION",1460,855,285,Purple,In(1.9));
        Text("Feature illustration · no fabricated transfer screen",21,750,965,Muted);
    }
    static void Scene7() {
        Head("AI CLOSE.",76,135,126,.1,Paper);Head("YOU IN CONTROL.",76,285,104,.35,Purple);
        Shot(ai,AiCrop,1100,450,660,560,In(.6));
        string[] labels={"ASK","REVIEW","DECIDE"};
        for(int i=0;i<3;i++){
            float p=In(.9+i*.55);bool on=(int)(Math.Max(0,time-2)/2)%3==i;
            Panel(90+45*(1-p),520+i*130,800,100,on?Lime:Color.FromArgb(28,38,53),22);
            Text(labels[i],47,125+45*(1-p),542+i*130,on?Ink:Paper,true);
            Text((i+1).ToString("00"),24,800,552+i*130,on?Ink:Muted);
        }
        Tap(1500,872,6.2);Label("ACTUAL ASSISTANT CAPTURE",1110,410,Muted);
    }
    static void Scene8() {
        float p=In(.5);Head("LESS FRICTION.",76,150,135,.1,Paper);Head("MORE FLOW.",76,310,154,.35,Lime);
        Shot(profiles,ProfileCrop,80,620,820,325,p);
        Shot(home,HomeCrop,1370,310,430,350,In(.7));Shot(queue,QueueCrop,990,670,560,300,In(.9));
        Pill("SOLO DEVELOPERS",90,520,330,Purple,In(1));Pill("DEVELOPMENT TEAMS",440,520,400,Purple,In(1.3));
        Line(900,785,990,785,Lime,4);Line(1510,660,1510,690,Lime,4);
        Circle(1780,850,65+(float)Math.Sin(time*1.4)*10,Lime,4);
    }
    static void Scene9() {
        Head("MAKE ROOM",76,185,154,.1,Paper);Head("TO BUILD.",76,365,175,.35,Lime);
        Head("NitroHub",95,620,75,.8,Purple);
        float p=In(1.1);Line(100,755,100+1700*p,755,Lime,4);
        Text("ahmed-m-hussein.github.io/NitroDeck.io/",46,100,835,Alpha(Paper,In(1.2)),true);
        Text("Your workflow. At your fingertips.",30,100,925,Alpha(Muted,In(1.4)));
        Circle(1660,440,150+(float)Math.Sin(time)*15,Alpha(Purple,.7f),3);Circle(1660,440,100,Lime,4);
        Text("N",140,1608,355,Paper,true);
    }
    static void Draw(int scene,int frame,int offset) {
        time=frame/(double)FPS;Base(scene,offset+frame);
        switch(scene){case 0:Scene0();break;case 1:Scene1();break;case 2:Scene2();break;case 3:Scene3();break;case 4:Scene4();break;case 5:Scene5();break;case 6:Scene6();break;case 7:Scene7();break;case 8:Scene8();break;case 9:Scene9();break;}
        // Brief graphic wipe separates chapters while all scene timing stays exact.
        float wipe=1-In(0,.45);if(wipe>0)Rect(W*(1-wipe),0,W*wipe,H,Lime);
    }
    public static void Render(string root) {
        string sources=Path.Combine(root,"output/nitrohub-film/assets"), dest=Path.Combine(root,"output/nitrohub-motion/assets");Directory.CreateDirectory(dest);
        home=Image.FromFile(Path.Combine(root,"assets/media/shot-home.jpg"));queue=Image.FromFile(Path.Combine(root,"assets/media/shot-queue.jpg"));ai=Image.FromFile(Path.Combine(root,"assets/media/shot-ai.jpg"));profiles=Image.FromFile(Path.Combine(sources,"profiles-raw.png"));setup=Image.FromFile(Path.Combine(root,"assets/media/agent-windows-profiles.jpg"));
        int[] seconds={8,7,10,10,10,10,10,10,8,7};int offset=0;
        for(int scene=0;scene<10;scene++){
            string path=Path.Combine(dest,scene.ToString("00")+"-silent.mp4");
            var start=new ProcessStartInfo(Path.Combine(root,".video-tools/Shotcut/ffmpeg.exe"));start.UseShellExecute=false;start.CreateNoWindow=true;start.RedirectStandardInput=true;
            start.ArgumentList.Add("-y");start.ArgumentList.Add("-hide_banner");start.ArgumentList.Add("-loglevel");start.ArgumentList.Add("error");start.ArgumentList.Add("-f");start.ArgumentList.Add("rawvideo");start.ArgumentList.Add("-pixel_format");start.ArgumentList.Add("bgr24");start.ArgumentList.Add("-video_size");start.ArgumentList.Add("1920x1080");start.ArgumentList.Add("-framerate");start.ArgumentList.Add("24");start.ArgumentList.Add("-i");start.ArgumentList.Add("pipe:0");start.ArgumentList.Add("-an");start.ArgumentList.Add("-c:v");start.ArgumentList.Add("libx264");start.ArgumentList.Add("-preset");start.ArgumentList.Add("fast");start.ArgumentList.Add("-crf");start.ArgumentList.Add("19");start.ArgumentList.Add("-pix_fmt");start.ArgumentList.Add("yuv420p");start.ArgumentList.Add(path);
            using(var proc=Process.Start(start))using(var bmp=new Bitmap(W,H,PixelFormat.Format24bppRgb)){
                g=Graphics.FromImage(bmp);g.SmoothingMode=SmoothingMode.AntiAlias;g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
                var buffer=new byte[W*H*3];
                for(int f=0;f<seconds[scene]*FPS;f++){
                    Draw(scene,f,offset);
                    if(f==72)bmp.Save(Path.Combine(dest,scene.ToString("00")+"-preview.png"),ImageFormat.Png);
                    var data=bmp.LockBits(new Rectangle(0,0,W,H),ImageLockMode.ReadOnly,PixelFormat.Format24bppRgb);Marshal.Copy(data.Scan0,buffer,0,buffer.Length);bmp.UnlockBits(data);proc.StandardInput.BaseStream.Write(buffer,0,buffer.Length);
                }
                proc.StandardInput.Close();proc.WaitForExit();g.Dispose();if(proc.ExitCode!=0)throw new Exception("Scene encoding failed: "+scene);
            }
            offset+=seconds[scene]*FPS;Console.WriteLine("Motion scene "+(scene+1)+"/10 rendered");
        }
        if(offset!=2160)throw new Exception("Incorrect frame count");home.Dispose();queue.Dispose();ai.Dispose();profiles.Dispose();setup.Dispose();
    }
}
