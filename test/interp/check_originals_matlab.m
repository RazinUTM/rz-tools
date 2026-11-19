% Title: Check of the original NURBS / Hermite shape function files (read only)
% Attempt: to test NURBS_SF, HERMITE_CON_SF, HERMITE_nCON_SF, MAP_HERMITE_*_SF, HERMITE_SF
%          & to export reference values (originals_reference.json) for the JavaScript codes
% Created on: 13/11/2026 by Claude (not yet double checked by Razin)
% Last updated: 13/11/2026 by Claude
% Double checked on: -
% Run: SF_ORIG="<folder>" matlab -batch "check_originals_matlab" > check_originals_matlab.log
orig = getenv('SF_ORIG'); % folder of the original files: .../BACKUP/CODING/MODULES/SHAPE_FUNCTION (read only)
addpath(orig);
out = struct();

%% NURBS_SF
p = 2; q = 3;
xi  = [0 0 0 0.25 0.5 0.75 1 1 1];        % 6 control points, degree 2
eta = [0 0 0 0 1/3 2/3 1 1 1 1];          % 6 control points, degree 3
ncx = length(xi)-p-1; ncy = length(eta)-q-1;
w = 1 + 0.5*sin((1:ncx*ncy)');            % weights (not all equal)
cpw = [zeros(ncx*ncy,2) w];
pts = [0 0; 0.1 0.2; 0.25 0.5; 0.3 0.7; 0.5 1/3; 0.62 0.91; 0.999 0.5; 1 1; 0 1; 0.75 0];
try
    [Ri,dRds,dRdn] = NURBS_SF(pts,cpw,p,q,xi,eta);
    fprintf('NURBS_SF: size Ri = %dx%d\n',size(Ri));
    fprintf('NURBS_SF: max|sum(R)-1| = %g\n',max(abs(sum(Ri,2)-1)));
    fprintf('NURBS_SF: max|sum(dRds)| = %g , max|sum(dRdn)| = %g\n',max(abs(sum(dRds,2))),max(abs(sum(dRdn,2))));
    fprintf('NURBS_SF: min(R) = %g\n',min(Ri(:)));
    % derivative against central difference (interior points only)
    e = 1e-6; pin = pts([2 4 6],:);
    [~,d1,d2] = NURBS_SF(pin,cpw,p,q,xi,eta);
    Rp = NURBS_SF(pin+[e 0],cpw,p,q,xi,eta); Rm = NURBS_SF(pin-[e 0],cpw,p,q,xi,eta);
    fprintf('NURBS_SF: dRds vs FD, max diff = %g\n',max(max(abs(d1-(Rp-Rm)/(2*e)))));
    Rp = NURBS_SF(pin+[0 e],cpw,p,q,xi,eta); Rm = NURBS_SF(pin-[0 e],cpw,p,q,xi,eta);
    fprintf('NURBS_SF: dRdn vs FD, max diff = %g\n',max(max(abs(d2-(Rp-Rm)/(2*e)))));
    out.nurbs = struct('p',p,'q',q,'xi',xi,'eta',eta,'w',w','pts',pts,'Ri',Ri,'dRds',dRds,'dRdn',dRdn);
catch ME
    fprintf('NURBS_SF: ERROR %s\n',ME.message);
end
% a knot vector with a repeated interior knot & a non-open knot vector
try
    xi2 = [0 0 0 0.5 0.5 1 1 1]; n2 = length(xi2)-2-1;
    R2 = NURBS_SF([0.25 0.5; 0.5 0.5; 0.75 0.5],[zeros(n2*ncy,2) ones(n2*ncy,1)],2,q,xi2,eta);
    fprintf('NURBS_SF repeated knot: max|sum(R)-1| = %g\n',max(abs(sum(R2,2)-1)));
catch ME
    fprintf('NURBS_SF repeated knot: ERROR %s\n',ME.message);
end
try
    xi3 = 0:1/7:1; n3 = length(xi3)-2-1; % uniform, not open (not clamped)
    R3 = NURBS_SF([0.3 0.5; 0.5 0.5; 0.7 0.5],[zeros(n3*ncy,2) ones(n3*ncy,1)],2,q,xi3,eta);
    fprintf('NURBS_SF unclamped knots, points inside [xi(p+1),xi(end-p)]: max|sum(R)-1| = %g\n',max(abs(sum(R3,2)-1)));
catch ME
    fprintf('NURBS_SF unclamped knots: ERROR %s\n',ME.message);
end

%% HERMITE_CON_SF (16 dof, tensor product of cubic Hermite)
gp = [-1 -1; 1 -1; -1 1; 1 1; 0 0; 0.3 -0.7; -0.55 0.2; 0.9 0.4];
try
    NC = []; SC = []; TC = []; UC = [];
    for i = 1:size(gp,1)
        [N,d2s,d2n,d2sn] = HERMITE_CON_SF(gp(i,1),gp(i,2));
        NC = cat(1,NC,N'); SC = cat(1,SC,d2s'); TC = cat(1,TC,d2n'); UC = cat(1,UC,d2sn');
    end
    fprintf('HERMITE_CON_SF: N at the 4 corners (value dofs 1 5 9 13):\n'); disp(NC(1:4,[1 5 9 13]));
    fprintf('HERMITE_CON_SF: max|N(other dofs) at corners| = %g\n',max(max(abs(NC(1:4,setdiff(1:16,[1 5 9 13]))))));
    fprintf('HERMITE_CON_SF: max|sum(N value dofs)-1| at all points = %g\n',max(abs(sum(NC(:,[1 5 9 13]),2)-1)));
    % 2nd derivatives against central differences of N
    e = 1e-4; g = gp(6,:);
    f = @(a,b) HERMITE_CON_SF(a,b);
    Nss = (f(g(1)+e,g(2))-2*f(g(1),g(2))+f(g(1)-e,g(2)))/e^2;
    Nnn = (f(g(1),g(2)+e)-2*f(g(1),g(2))+f(g(1),g(2)-e))/e^2;
    Nsn = (f(g(1)+e,g(2)+e)-f(g(1)+e,g(2)-e)-f(g(1)-e,g(2)+e)+f(g(1)-e,g(2)-e))/(4*e^2);
    fprintf('HERMITE_CON_SF: d2Nts/d2Ntn/d2Ntsn vs FD, max diff = %g / %g / %g\n', ...
        max(abs(Nss-SC(6,:)')),max(abs(Nnn-TC(6,:)')),max(abs(Nsn-UC(6,:)')));
    % derivative dofs at corner 1: dN2/ds, dN3/dn, d2N4/dsdn
    c = [-1 -1];
    dNs = (f(c(1)+e,c(2))-f(c(1),c(2)))/e; dNn = (f(c(1),c(2)+e)-f(c(1),c(2)))/e;
    fprintf('HERMITE_CON_SF: at corner 1, dN2/ds = %.4f , dN3/dn = %.4f (one-sided FD)\n',dNs(2),dNn(3));
    out.hcon = struct('gp',gp,'N',NC,'d2s',SC,'d2n',TC,'d2sn',UC);
catch ME
    fprintf('HERMITE_CON_SF: ERROR %s\n',ME.message);
end

%% HERMITE_nCON_SF (12 dof)
try
    NN = []; 
    for i = 1:size(gp,1)
        [N,dx,dy,dxx,dyy,dxy] = HERMITE_nCON_SF(gp(i,1),gp(i,2));
        NN = cat(1,NN,N');
        if i==1, D1x = dx'; D1y = dy'; end
        if i==6, X6 = dxx'; Y6 = dyy'; XY6 = dxy'; Dx6 = dx'; Dy6 = dy'; end
    end
    fprintf('HERMITE_nCON_SF: N at the 4 corners (value dofs 1 4 7 10):\n'); disp(NN(1:4,[1 4 7 10]));
    fprintf('HERMITE_nCON_SF: max|sum(N value dofs)-1| = %g\n',max(abs(sum(NN(:,[1 4 7 10]),2)-1)));
    fprintf('HERMITE_nCON_SF: at corner 1 (xi=-1,eta=-1): dN2/dxi = %g, dN2/deta = %g, dN3/dxi = %g, dN3/deta = %g\n',D1x(2),D1y(2),D1x(3),D1y(3));
    e = 1e-4; g = gp(6,:);
    f = @(a,b) HERMITE_nCON_SF(a,b);
    Nss = (f(g(1)+e,g(2))-2*f(g(1),g(2))+f(g(1)-e,g(2)))/e^2;
    Nnn = (f(g(1),g(2)+e)-2*f(g(1),g(2))+f(g(1),g(2)-e))/e^2;
    Nsn = (f(g(1)+e,g(2)+e)-f(g(1)+e,g(2)-e)-f(g(1)-e,g(2)+e)+f(g(1)-e,g(2)-e))/(4*e^2);
    Ns = (f(g(1)+e,g(2))-f(g(1)-e,g(2)))/(2*e); Nn = (f(g(1),g(2)+e)-f(g(1),g(2)-e))/(2*e);
    fprintf('HERMITE_nCON_SF: dNdx/dNdy vs FD, max diff = %g / %g\n',max(abs(Ns-Dx6')),max(abs(Nn-Dy6')));
    fprintf('HERMITE_nCON_SF: d2x/d2y/d2xy vs FD, max diff = %g / %g / %g\n',max(abs(Nss-X6')),max(abs(Nnn-Y6')),max(abs(Nsn-XY6')));
    out.hncon = struct('gp',gp,'N',NN);
catch ME
    fprintf('HERMITE_nCON_SF: ERROR %s\n',ME.message);
end

%% MAP_HERMITE_nCON_SF on a 2a x 2b rectangle (a ~= b)
try
    a = 2; b = 0.5; % half sizes: x = a*xi, y = b*eta
    node_ele = [-a -b; a -b; a b; -a b];
    dN_mapx = [-1 1 1 -1]/4; dN_mapy = [-1 -1 1 1]/4; % at xi=eta=0 (enough for a rectangle)
    [N,dx,dy,dxx,dyy,dxy] = HERMITE_nCON_SF(-1,-1);
    [G,detJ,NTm] = MAP_HERMITE_nCON_SF(N,dxx,dyy,dxy,dN_mapx,dN_mapy,node_ele,1);
    fprintf('MAP_HERMITE_nCON_SF: matJ = diag(%g,%g); N2,N3 scaled by: %g , %g\n',a,b,NTm(2)/N(2),NTm(3)/N(3));
    % slope of the mapped functions at corner 1 in physical coordinates
    e = 1e-5;
    fm = @(s,t) localmap(s,t,dN_mapx,dN_mapy,node_ele);
    dNdy_phys = (fm(-1,-1+e)-fm(-1,-1))/(e*b); dNdx_phys = (fm(-1+e,-1)-fm(-1,-1))/(e*a);
    fprintf('MAP_HERMITE_nCON_SF: at corner 1, physical dN2/dy = %.4f , dN3/dx = %.4f (a unit rotation dof needs +-1)\n',dNdy_phys(2),dNdx_phys(3));
catch ME
    fprintf('MAP_HERMITE_nCON_SF: ERROR %s\n',ME.message);
end

%% MAP_HERMITE_CON_SF on the same rectangle
try
    [N,d2s,d2n,d2sn] = HERMITE_CON_SF(-1,-1);
    fm = @(s,t) localmapC(s,t,dN_mapx,dN_mapy,node_ele);
    e = 1e-5;
    N0 = fm(-1,-1);
    dNdx_phys = (fm(-1+e,-1)-N0)/(e*a); dNdy_phys = (fm(-1,-1+e)-N0)/(e*b);
    dNdxy = (fm(-1+e,-1+e)-fm(-1+e,-1)-fm(-1,-1+e)+N0)/(e^2*a*b);
    fprintf('MAP_HERMITE_CON_SF: at corner 1, physical dN2/dx = %.4f , dN3/dy = %.4f , d2N4/dxdy = %.4f (each needs 1)\n',dNdx_phys(2),dNdy_phys(3),dNdxy(4));
catch ME
    fprintf('MAP_HERMITE_CON_SF: ERROR %s\n',ME.message);
end

%% HERMITE_SF (symbolic)
try
    SF = HERMITE_SF(2);
    fprintf('HERMITE_SF(2): %d functions; first four:\n',length(SF)); disp(SF(1:4).');
catch ME
    fprintf('HERMITE_SF(2): ERROR %s\n',ME.message);
end

fid = fopen('originals_reference.json','w'); fwrite(fid,jsonencode(out)); fclose(fid);
fprintf('done\n');

function N = localmap(s,t,dN_mapx,dN_mapy,node_ele)
    [N,~,~,dxx,dyy,dxy] = HERMITE_nCON_SF(s,t);
    [~,~,N] = MAP_HERMITE_nCON_SF(N,dxx,dyy,dxy,dN_mapx,dN_mapy,node_ele,1);
end
function N = localmapC(s,t,dN_mapx,dN_mapy,node_ele)
    [N,d2s,d2n,d2sn] = HERMITE_CON_SF(s,t);
    [~,N] = MAP_HERMITE_CON_SF(N,d2s,d2n,d2sn,dN_mapx,dN_mapy,node_ele,1);
end
