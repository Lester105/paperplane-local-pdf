import { memo } from "react";
import {
  ArrowRight,
  Download,
  FileEdit,
  FilePlus2,
  Files,
  FileText,
  PenLine,
  ShieldCheck,
  Type,
} from "lucide-react";

export interface WelcomeScreenProps {
  sourceBytes: Uint8Array | null;
  onOpenPdf: () => void;
  onResumeEdit: () => void;
}

export const WelcomeScreen = memo(function WelcomeScreen({
  sourceBytes,
  onOpenPdf,
  onResumeEdit,
}: WelcomeScreenProps) {
  return (
    <section className="welcome-screen">
      <div className="welcome-copy">
        <div className="eyebrow">
          <span className="eyebrow-dot" /> PRIVATE BY DESIGN
        </div>
        <h1>
          Your PDFs.
          <br />
          <span>Your space.</span>
        </h1>
        <p>A calm, capable PDF workspace that stays right here on your device. No uploads, accounts, or cloud storage.</p>
        <div className="welcome-actions">
          <button className="button button-primary welcome-open" onClick={onOpenPdf}>
            <FilePlus2 size={17} /> Open a PDF <ArrowRight size={16} />
          </button>
          {sourceBytes && (
            <button type="button" className="welcome-resume" onClick={onResumeEdit}>
              <FileEdit size={17} /> Resume edit unsaved document <ArrowRight size={16} />
            </button>
          )}
        </div>
        <div className="welcome-footnote">
          <ShieldCheck size={15} /> Files stay on this device, always.
        </div>
      </div>
      <div className="welcome-art" aria-hidden="true">
        <div className="art-glow" />
        <div className="art-page page-back">
          <div />
          <div />
          <div />
        </div>
        <div className="art-page page-front">
          <div className="art-page-head">
            <span className="art-icon">
              <FileText size={19} />
            </span>
            <span className="art-tag">PDF</span>
          </div>
          <div className="art-title-line" />
          <div className="art-copy-line wide" />
          <div className="art-copy-line" />
          <div className="art-highlight" />
          <div className="art-copy-line wide" />
          <div className="art-copy-line short" />
          <div className="art-chart">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <div className="art-float float-privacy">
          <ShieldCheck size={16} />
          <span>Private by design</span>
        </div>
        <div className="art-float float-edit">
          <PenLine size={15} />
          <span>Made for markup</span>
        </div>
      </div>
      <div className="welcome-bottom">
        <span>
          <Type size={15} /> Add text & mark up
        </span>
        <i />
        <span>
          <Files size={15} /> Organize pages
        </span>
        <i />
        <span>
          <Download size={15} /> Save locally
        </span>
      </div>
    </section>
  );
});
