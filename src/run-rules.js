export const MAP_LAYOUT=Object.freeze({
 layers:16,rowGap:200,padding:80,width:920,
 dashLength:3,dashGap:7,minNodeDistance:150,
 get height(){return (this.layers-1)*this.rowGap+2*this.padding;},
});
export const NODE_LABELS=Object.freeze({monster:'战斗',elite:'精英',rest:'休息处',boss:'首领',event:'事件',shop:'商店'});
export const SHOP_CATEGORIES=[['armor','防具'],['gloves','武器'],['charm','护符'],['skill','技能']];
export const EXPEDITION_RULES=Object.freeze({guideSteps:3,guideGold:100,huntBossHealthFactor:.88});
export const WORKSHOP_VOUCHER_PRICE=45;
