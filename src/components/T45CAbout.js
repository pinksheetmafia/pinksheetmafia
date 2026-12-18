import React from 'react';
import AboutPage from './about/AboutPage.js';
import { aboutTabs } from './about/tabs.js';
import { EpStats, SyllabusStats } from './about/SchoolStats.js';
import { PLATFORMS as ALL_PLATFORMS } from './about/platforms.js';
import photo from './T45C/images/t45c.webp';

// The T-45C's About page, a skeleton (2026-12-15) while the program is unlisted. The table is
// read when the page renders, not when the module loads (see TH73AAbout.js for why).
const content = () => ({
  '/t45c/eps-limits': {
    stats: <EpStats platforms={ALL_PLATFORMS.t45c} byAircraft />,
    icon: 'eps',
    blurb: 'The T-45C immediate action items.',
    more: [
      'The EPs tab tests you on every procedure on the T-45C Immediate Action Items card, done on the cockpit poster.',
      'There is no T-45C limits exam sheet, so the Limits tab is the site\'s own selection from NATOPS Chapter 4.',
    ],
  },
  '/t45c/discuss': {
    stats: <SyllabusStats school="T-45C" />,
    icon: 'discuss',
    blurb: 'The discuss items in the T-45C syllabus.',
    more: [
      'The course flow and every event of the T-45C Undergraduate Strike and Advanced E-2 MCG. No discuss item has a page yet.',
    ],
  },
});

function T45CAbout() {
  return (
    <AboutPage
      title={<>Welcome to <em>T-45C Advanced</em></>}
      intro="T-45C training resources, being built."
      photo={photo}
      photoAlt="A T-45C Goshawk over the clouds"
      photoCrop="center 55%"
      tabs={aboutTabs('t45c', content())}
      explainer={
        <>
          <p>This section is for the T-45C. It is being built, and nothing here is finished or checked yet.</p>
          <p>
            Everything here is built by students, so it is only as good as what gets contributed. If you
            see something wrong, or want to help write a page, reach out at pinksheetmafia@gmail.com.
          </p>
          <p>
            If you're comfortable with code, contribute directly via our{' '}
            <a
              href="https://github.com/pinksheetmafia/pinksheetmafia"
              target="_blank"
              rel="noopener noreferrer"
              className="about-link"
            >
              open-source GitHub repo
            </a>.
          </p>
          <p>Thanks,<br />PinkSheetMafia</p>
        </>
      }
    />
  );
}

export default T45CAbout;
