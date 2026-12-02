"use client";
import React from "react";
import { ContainerScroll } from "@/components/ui/container-scroll-animation";

export function HeroScrollDemo() {
  return (
    <div className="flex flex-col overflow-hidden bg-neutral-950 text-white">
      <ContainerScroll
        titleComponent={
          <>
            <h1 className="text-4xl font-semibold text-white">
              Make room for <br />
              <span className="text-4xl md:text-[6rem] font-bold mt-1 leading-none text-[#C8E614]">
                Bins ERP Overview
              </span>
            </h1>
          </>
        }
      >
        <img
          src="/assets/aistudio/image_31a680e5.png"
          alt="Bins ERP business overview dashboard"
          height={720}
          width={1400}
          className="mx-auto rounded-2xl object-cover h-full w-full object-left-top"
          draggable={false}
        />
      </ContainerScroll>
    </div>
  );
}
