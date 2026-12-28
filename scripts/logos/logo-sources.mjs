const line = (source, pairs) =>
  pairs
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [slug, tickers] = pair.split("=");
      return { source, slug, tickers: tickers.split(",") };
    });

const COLOR_MARKS = line(
  "logos",
  `micron-icon=MU tsmc=TSM,2330.TW microsoft-icon=MSFT google-icon=GOOGL,GOOG meta-icon=META
   netflix-icon=NFLX broadcom-icon=AVGO mastercard=MA snowflake-icon=SNOW datadog-icon=DDOG
   cloudflare-icon=NET airbnb-icon=ABNB spotify-icon=SPOT mongodb-icon=MDB twilio-icon=TWLO
   reddit-icon=RDDT dropbox=DBX hubspot=HUBS`,
);

const MONO_MARKS = line(
  "simple-icons-16.0.0",
  `nvidia=NVDA intel=INTC amd=AMD qualcomm=QCOM arm=ARM apple=AAPL tesla=TSLA cisco=CSCO sap=SAP
   palantir=PLTR paloaltonetworks=PANW fortinet=FTNT okta=OKTA zoom=ZM shopify=SHOP
   paypal=PYPL visa=V americanexpress=AXP coinbase=COIN robinhood=HOOD uber=UBER lyft=LYFT
   doordash=DASH bookingdotcom=BKNG expedia=EXPE tripadvisor=TRIP roku=ROKU sony=SONY,6758.T
   samsung=005930.KS nike=NKE adidas=ADS.DE underarmour=UAA starbucks=SBUX mcdonalds=MCD cocacola=KO
   target=TGT ebay=EBAY etsy=ETSY alibabadotcom=BABA,9988.HK baidu=BIDU,9888.HK bilibili=BILI,9626.HK
   xiaomi=1810.HK meituan=3690.HK tripdotcom=TCOM,9961.HK toyota=TM honda=HMC ford=F
   generalmotors=GM volkswagen=VOW3.DE bmw=BMW.DE ferrari=RACE porsche=P911.DE boeing=BA
   airbus=AIR.PA generalelectric=GE siemens=SIE.DE caterpillar=CAT johndeere=DE 3m=MMM ups=UPS
   fedex=FDX shell=SHEL bankofamerica=BAC goldmansachs=GS wellsfargo=WFC hsbc=HSBC,0005.HK
   merck=MRK abbvie=ABBV dell=DELL hp=HPQ lenovo=0992.HK seagate=STX netapp=NTAP atlassian=TEAM
   gitlab=GTLB elastic=ESTC unity=U roblox=RBLX ea=EA pinterest=PINS snapchat=SNAP
   duolingo=DUOL figma=FIG intuit=INTU autodesk=ADSK box=BOX verizon=VZ atandt=T vodafone=VOD
   puma=PUM.DE hermes=RMS.PA unilever=UL lucid=LCID polestar=PSNY
   stmicroelectronics=STM nxp=NXPI rakuten=4755.T grab=GRAB nokia=NOK
   ericsson=ERIC supermicro=SMCI microstrategy=MSTR schneiderelectric=SU.PA marriott=MAR hilton=HLT
   delta=DAL unitedairlines=UAL americanairlines=AAL southwestairlines=LUV ryanair=RYAAY
   blackberry=BB garmin=GRMN peloton=PTON instacart=CART`,
);

const LEGACY_MARKS = line(
  "simple-icons-8.0.0",
  `amazon=AMZN oracle=ORCL salesforce=CRM adobe=ADBE ibm=IBM warnerbros=WBD nintendo=NTDOY,7974.T
   pepsi=PEP walmart=WMT mercedes=MBG.DE logitech=LOGI westerndigital=WDC docusign=DOCU tmobile=TMUS
   sandisk=SNDK`,
);

export const LOGO_ENTRIES = [...COLOR_MARKS, ...MONO_MARKS, ...LEGACY_MARKS];
