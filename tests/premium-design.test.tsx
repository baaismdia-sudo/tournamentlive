import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {MemoryRouter} from "react-router-dom";
import assert from "node:assert/strict";
import {getDesign, DEFAULT_SECTIONS, resolveSections, presetTheme, PRESETS, safeImageUrl, isTournamentArchive} from "../src/features/publicSite/design";
import {getPublicThemeVars} from "../src/features/publicSite/hooks/usePublicSiteTheme";
import {PremiumHome, type HomeData} from "../src/features/publicSite/components/PremiumHome";
const tournament={id:"test",name:"Test Cup",slug:"test-cup",sport:"Football",season:"2026",description:null,status:"active",logo_url:null,cover_image_url:null,starts_at:null,ends_at:null};
const base={site_title:"",tagline:"",show_gallery:true,show_sponsors:true,show_news:true,show_live_stream:false,homepage_sections:DEFAULT_SECTIONS};
const team={id:"1",name:"Real team",logo_url:null,coach_name:null,manager_name:null};
const m={id:"real-match",status:"live",home:team,away:{...team,name:"Other team"},home_score:2,away_score:1,scheduled_at:null};
const data:HomeData={teams:[team],liveMatches:[m],upcomingMatches:[],results:[],news:[],sponsors:[],galleryImages:[],players:[],leaders:[],rounds:[],standings:[],streams:[],stats:{teams:1,matches:1}};
const render=(theme:any,settings:any,homeData=data,tournamentData:any=tournament)=>renderToStaticMarkup(<MemoryRouter><PremiumHome tournament={tournamentData} theme={theme} settings={settings} data={homeData}/></MemoryRouter>);
for(const p of PRESETS){const theme=presetTheme(p.id);assert.equal(getDesign(theme).preset,p.id);assert.equal(getPublicThemeVars(theme,p.mode)["--color-primary"],p.primary);const html=render(theme,base);assert.ok(html.includes(`data-preset="${p.id}"`));assert.ok(html.includes("Test Cup")&&html.includes("Real team")&&html.includes("2 – 1")&&html.includes("/live/real-match"));console.log("PASS preset",p.name);}
assert.equal(getDesign(null).preset,"elite");assert.equal(getDesign({layout_variant:"minimal"}).preset,"minimal");
assert.equal(getPublicThemeVars({...presetTheme("elite"),primary_color:"#123456"},"dark")["--color-primary"],"#123456");
assert.equal(resolveSections([{key:"hero",visible:false},{key:"hero",visible:true},{key:"unknown",visible:true}])[0].visible,false);
assert.equal(resolveSections([{key:"hero",visible:false},{key:"hero",visible:true}]).filter(s=>s.key==="hero").length,1);
assert.ok(resolveSections([]).some(s=>s.key==="standings"));
assert.equal(safeImageUrl("javascript:alert(1)"),undefined);assert.equal(safeImageUrl("https://example.com/banner.jpg"),"https://example.com/banner.jpg");
assert.ok(!render(presetTheme("elite"),{...base,homepage_sections:DEFAULT_SECTIONS.map(s=>s.key==="hero"?{...s,visible:false}:s)}).includes("<h1>"));
assert.ok(!render(presetTheme("elite"),base,{...data,liveMatches:[],teams:[],stats:{teams:0,matches:0}}).includes("Real team"));
console.log("PASS legacy compatibility, actual score links, empty data, invalid image URL, unique and hidden sections");

for(const page_layout of ["matchday","editorial","compact"] as const) {
  const theme=presetTheme("elite");
  theme.design_options={...theme.design_options,page_layout,content_width:"wide"};
  assert.equal(getDesign(theme).content_width,"wide");
  assert.ok(render(theme,base).includes('data-layout="'+page_layout+'"'));
}
assert.equal(isTournamentArchive({status:"active",rental_ends_at:"2020-01-01T00:00:00Z"}),true);
assert.equal(isTournamentArchive({status:"active",rental_ends_at:"2099-01-01T00:00:00Z"}),false);
const archive=render(presetTheme("elite"),base,data,{...tournament,status:"archived"});
assert.ok(archive.includes("Score archive")&&archive.includes("LAST RECORDED SCORE")&&!archive.includes("LIVE NOW")&&archive.includes("2 – 1"));
console.log("PASS all three page layouts, wide layout option, expiry, and historical score rendering");
