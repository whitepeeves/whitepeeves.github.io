// erosión fluvial implícita (Braun-Willett) con relleno por prioridad
#include <stdlib.h>
#include <math.h>
#include <string.h>
static double*K;static int*V;static int n;
static void push(double k,int v){int i=n++;while(i){int p=(i-1)>>1;if(K[p]<=k)break;K[i]=K[p];V[i]=V[p];i=p;}K[i]=k;V[i]=v;}
static int pop(double*o){int v=V[0];*o=K[0];double k=K[--n];int q=V[n],i=0;for(;;){int c=2*i+1;if(c>=n)break;if(c+1<n&&K[c+1]<K[c])c++;if(K[c]>=k)break;K[i]=K[c];V[i]=V[c];i=c;}K[i]=k;V[i]=q;return v;}
void run(double*h,const double*U,const double*Er,const unsigned char*land,const double*rnd,double*A,int*rec,int w,int H,double cell,int it,double dt,double tal){
 int N=w*H;K=malloc(8*(N+9));V=malloc(4*(N+9));int*ord=malloc(4*N);char*s=malloc(N);double*f=malloc(8*N);
 int dx[8]={1,-1,0,0,1,1,-1,-1},dy[8]={0,0,1,-1,1,-1,1,-1};
 for(int t=0;t<=it;t++){
  n=0;memset(s,0,N);int m=0;for(int i=0;i<N;i++){A[i]=cell*cell;rec[i]=i;if(!land[i]){s[i]=1;h[i]=0;push(0,i);}}
  while(n){double k;int i=pop(&k);ord[m++]=i;f[i]=k;int x=i%w,y=i/w;for(int d=0;d<8;d++){int a=x+dx[d],b=y+dy[d];if(a<0||b<0||a>=w||b>=H)continue;int j=b*w+a;if(s[j])continue;s[j]=1;double e=h[j]>k?h[j]:k+1e-4;rec[j]=i;push(e+1e-3*rnd[j],j);if(h[j]<k)h[j]=k+1e-4;}}
  // receptor: la bajada más fuerte entre lo ya ordenado
  for(int q=0;q<m;q++){int i=ord[q];if(!land[i])continue;int x=i%w,y=i/w;double best=0;int r=rec[i];for(int d=0;d<8;d++){int a=x+dx[d],b=y+dy[d];if(a<0||b<0||a>=w||b>=H)continue;int j=b*w+a;if(f[j]>=f[i])continue;double sl=(h[i]-h[j])/(d<4?1:1.4142)*(0.85+.3*rnd[(i*7+d*13)%N]);if(sl>best){best=sl;r=j;}}rec[i]=r;}
  for(int q=m-1;q>=0;q--){int i=ord[q];if(rec[i]!=i)A[rec[i]]+=A[i];}
  if(t==it)break;
  for(int q=0;q<m;q++){int i=ord[q];if(!land[i])continue;int r=rec[i];double L=cell*((abs(i%w-r%w)+abs(i/w-r/w))>1?1.4142:1);double c=Er[i]*dt*sqrt(A[i])/L;h[i]=(h[i]+U[i]*dt+c*h[r])/(1+c);double mx=h[r]+tal*L;if(h[i]>mx)h[i]=mx;}
 }
 free(K);free(V);free(ord);free(s);free(f);}

// ── a 2 m: gotas que bajan arrancando y dejando tierra
static unsigned long long S=88172645463325252ULL;static float R(){S^=S<<13;S^=S>>7;S^=S<<17;return (S>>40)/16777216.f;}
void gotas(float*h,const unsigned char*ok,int w,int H,int n,float fuerza){
 const int r=2;
 for(int d=0;d<n;d++){float x=2+R()*(w-5),y=2+R()*(H-5);if(!ok[(int)y*w+(int)x])continue;float vx=0,vy=0,sp=1,wa=1,se=0;
  for(int s=0;s<46;s++){int i=x,j=y;if(i<r+1||j<r+1||i>=w-r-2||j>=H-r-2)break;int k=j*w+i;if(!ok[k])break;float a=x-i,b=y-j,p=h[k],q=h[k+1],u=h[k+w],v=h[k+w+1];
   float gx=(q-p)*(1-b)+(v-u)*b,gy=(u-p)*(1-a)+(v-q)*a,h0=p*(1-a)*(1-b)+q*a*(1-b)+u*(1-a)*b+v*a*b;
   vx=vx*.12f-gx*.88f;vy=vy*.12f-gy*.88f;float l=sqrtf(vx*vx+vy*vy);if(l<1e-5f)break;vx/=l;vy/=l;x+=vx;y+=vy;int i2=x,j2=y;if(i2<1||j2<1||i2>=w-2||j2>=H-2)break;int k2=j2*w+i2;float a2=x-i2,b2=y-j2,h1=h[k2]*(1-a2)*(1-b2)+h[k2+1]*a2*(1-b2)+h[k2+w]*(1-a2)*b2+h[k2+w+1]*a2*b2,dh=h1-h0;
   float cap=fmaxf(-dh,.01f)*sp*wa*3.2f;
   if(se>cap||dh>0){float g=dh>0?fminf(dh,se):(se-cap)*.3f;se-=g;h[k]+=g*(1-a)*(1-b);h[k+1]+=g*a*(1-b);h[k+w]+=g*(1-a)*b;h[k+w+1]+=g*a*b;}
   else{float g=fminf((cap-se)*.3f*fuerza,-dh);float ws=0,W[25];int z=0;for(int B=-r;B<=r;B++)for(int A=-r;A<=r;A++){float dd=2.6f-sqrtf((A-a)*(A-a)+(B-b)*(B-b));W[z]=dd>0?dd:0;ws+=W[z++];}z=0;for(int B=-r;B<=r;B++)for(int A=-r;A<=r;A++)h[k+B*w+A]-=g*W[z++]/ws;se+=g;}
   sp=sqrtf(fmaxf(0,sp*sp-dh*2.2f));if(sp>7)sp=7;wa*=.975f;}}}
// ladera máxima: lo que pasa de `tan` resbala
void derrumbe(float*h,const unsigned char*ok,int w,int H,float cell,float tan,int it){int dx[4]={1,-1,0,0},dy[4]={0,0,1,-1};for(int t=0;t<it;t++)for(int j=1;j<H-1;j++)for(int i=1;i<w-1;i++){int k=j*w+i;if(!ok[k])continue;for(int d=0;d<4;d++){int q=k+dy[d]*w+dx[d];float e=h[k]-h[q]-tan*cell;if(e>0){h[k]-=e*.22f;h[q]+=e*.22f;}}}}
// corredor: distancia a una polilínea y valor interpolado (altura, ancho), quedándose con lo más próximo
void corredor(const float*P,int n,float*D,float*V,float*B,int w,int H,float x0,float z0,float cell,float reach){
 for(int s=0;s<n-1;s++){const float*a=P+s*4,*b=a+4;float ux=b[0]-a[0],uz=b[1]-a[1],l2=ux*ux+uz*uz+1e-6f;
  int i0=fmaxf(0,(fminf(a[0],b[0])-reach-x0)/cell),i1=fminf(w-1,(fmaxf(a[0],b[0])+reach-x0)/cell+1),j0=fmaxf(0,(fminf(a[1],b[1])-reach-z0)/cell),j1=fminf(H-1,(fmaxf(a[1],b[1])+reach-z0)/cell+1);
  for(int j=j0;j<=j1;j++)for(int i=i0;i<=i1;i++){float x=x0+i*cell,z=z0+j*cell,t=((x-a[0])*ux+(z-a[1])*uz)/l2;t=t<0?0:t>1?1:t;float dx=a[0]+ux*t-x,dz=a[1]+uz*t-z,d=sqrtf(dx*dx+dz*dz);int k=j*w+i;if(d<D[k]){D[k]=d;V[k]=a[2]+(b[2]-a[2])*t;B[k]=a[3]+(b[3]-a[3])*t;}}}}
