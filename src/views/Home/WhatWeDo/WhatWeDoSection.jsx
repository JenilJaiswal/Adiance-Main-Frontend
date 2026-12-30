// 28 Dec 2026: corrected copy of WhatWeDo.jsx (MOQ and SoC list).
// WhatWeDo.jsx is no longer imported and can be deleted later.
import "./WhatWeDo.css";

const WhatWeDo = () => {
  return (
    <div className="wwd-container">
      <div className="wwd-content">
        <h2 className="wwd-heading">
          The Only Fully White-Label Surveillance Ecosystem on a Non-Chinese Supply Chain
        </h2>

        <p className="wwd-description">
          Adiance Technologies manufactures more than cameras — we ship the complete
          surveillance stack under your brand. Camera, NVR, cloud VMS, mobile app,
          on-device edge AI, GenAI video intelligence, and a bridge device that
          converts your existing installed base into managed cloud revenue.
          Every layer carries your name, not ours.
          <br /><br />
          Built in India on Qualcomm, Ambarella and Novatek SoCs,
          our cameras are NDAA Section 889 compliant and BIS-registered
          (R-72003735, covering both Adiance and ArcisAI brands — verifiable on
          the BIS CRS portal). Our ArcisAI Cloud VMS is STQC certified.
          <br /><br />
          For distributors, integrators, telecoms and brands targeting US, UK, EU,
          GCC and ANZ markets where supply-chain compliance now decides who wins
          tenders — we are the OEM/ODM partner that lets you bid, brand and deliver
          on your terms. MOQ 1,000 units for international orders (2,500 units
          in India). Branded production in 8–12 weeks.
        </p>
      </div>
    </div>
  );
};

export default WhatWeDo;
