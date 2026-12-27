package be.ourouk.savvy;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class Main extends Activity {
 static final String HOME="https://appassets.androidplatform.net/index.html";
 WebView web;
 ValueCallback<Uri[]> picker;
 String pending;
 void message(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  FrameLayout frame=new FrameLayout(this);
  frame.setBackgroundColor(0xfff7f9f5);
  web=new WebView(this);
  frame.addView(web);
  if(Build.VERSION.SDK_INT>=35){
   frame.setOnApplyWindowInsetsListener((v,i)->{
    android.graphics.Insets a=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(a.left,a.top,a.right,a.bottom);return WindowInsets.CONSUMED;
   });
   frame.post(()->{if(frame.getWindowInsetsController()!=null)frame.getWindowInsetsController().setSystemBarsAppearance(24,24);});
  }
  setContentView(frame);
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
    Uri u=r.getUrl();
    if(HOME.equals(u.toString()))return false;
    if(r.isForMainFrame() && ("https".equals(u.getScheme())||"http".equals(u.getScheme())))
     try{startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));}
     catch(ActivityNotFoundException e){message("No browser available");}
    return true;
   }
   public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
    Uri u=r.getUrl(); String path=u.getPath();
    if("https".equals(u.getScheme()) && "appassets.androidplatform.net".equals(u.getAuthority()) && path!=null && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..")){
     String ext=path.substring(path.lastIndexOf('.')+1);
     String type=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
     if(ext.equals("js"))type="text/javascript";
     if(ext.equals("woff2"))type="font/woff2";
     if(ext.equals("webmanifest"))type="application/manifest+json";
     try{return new WebResourceResponse(type,null,getAssets().open(path.substring(1)));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,null);
   }
  });
  web.setWebChromeClient(new WebChromeClient(){
   public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams p){
    if(picker!=null)picker.onReceiveValue(null);
    picker=cb;
    try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1);}
    catch(ActivityNotFoundException e){picker=null;cb.onReceiveValue(null);message("No file picker available");}
    return true;
   }
  });
  web.addJavascriptInterface(new Object(){
   @JavascriptInterface public void exportJson(String data,String date){
    runOnUiThread(()->{
     if(pending!=null||!HOME.equals(web.getUrl()))return;
     pending=data;
     try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"savvy-"+date+".json"),2);}
     catch(ActivityNotFoundException e){pending=null;message("No file picker available");}
    });
   }
  },"SavvyAndroid");
  web.loadUrl(HOME);
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  Uri u=result==RESULT_OK&&data!=null?data.getData():null;
  if(u!=null&&!"content".equals(u.getScheme()))u=null;
  if(request==1&&picker!=null){picker.onReceiveValue(u==null?null:new Uri[]{u});picker=null;}
  if(request==2){
   String json=pending;pending=null;
   if(u==null)return;
   if(json==null){message("Please export again");return;}
   final Uri dest=u;
   new Thread(()->{
    try(OutputStream out=getContentResolver().openOutputStream(dest,"wt")){
     out.write(json.getBytes(StandardCharsets.UTF_8));
    }catch(Exception e){runOnUiThread(()->message("Backup failed. Please try again."));return;}
    runOnUiThread(()->message("Backup saved"));
   }).start();
  }
 }
}
