"use client";

import { useState } from "react";

const DEFAULT_FAQS = [
  {
    q: "What makes CST Sports the best Cricket Academy Software India offers?",
    a: "CST Sports unifies Cricket Academy Management Software, Sports Academy Management System, Sports Club Management Software, and automated Sports Fee Management Software in one multi-branch cloud & Android platform built specifically for Indian academies.",
  },
  {
    q: "Who can join the academy or register an academy on the platform?",
    a: "Players of all ages and skill levels can join batches, while cricket academies and sports clubs across India can start a 1-month free trial to manage admissions, coaches, fees, grounds, and matches.",
  },
  {
    q: "Is there a free trial session for players and academy admins?",
    a: "Yes. Players can book a free coaching trial at any branch, and academy owners can launch a 1-month free trial of our Sports Academy Management System with full access.",
  },
  {
    q: "How does Sports Fee Management Software track monthly and program fees?",
    a: "Our 12-month Sports Fee Management Software matrix tracks Paid, Partial, Due, and Overdue fees per player, generates instant digital receipts, and gives branch admins & accountants full visibility.",
  },
];

export default function FaqSection({
  tag = "FAQ",
  title = "QUESTIONS PARENTS ASK",
  faqs = DEFAULT_FAQS,
}) {
  const [openIdx, setOpenIdx] = useState(0);

  const toggle = (idx) => {
    setOpenIdx((prev) => (prev === idx ? null : idx));
  };

  return (
    <section className="section section--cream" id="faq">
      <div className="container">
        <div className="section-head" data-reveal>
          <span className="eyebrow">{tag}</span>
          <h2 className="title">
            QUESTIONS <em>PARENTS ASK</em>
          </h2>
        </div>

        <div className="faq" data-reveal>
          {faqs.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={idx} className={`faq__item ${isOpen ? "is-open" : ""}`}>
                <button
                  type="button"
                  className="faq__q"
                  onClick={() => toggle(idx)}
                  aria-expanded={isOpen}
                >
                  <span>{item.q}</span>
                  <i></i>
                </button>
                <div
                  className="faq__a"
                  style={{
                    height: isOpen ? "auto" : "0px",
                    overflow: "hidden",
                    transition: "height 0.4s cubic-bezier(.22,.8,.24,1)",
                  }}
                >
                  <p>{item.a}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
