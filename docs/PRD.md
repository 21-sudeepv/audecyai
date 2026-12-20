# PRD: Audecy NPI Studio

## Problem
Product companies spend weeks per part on new product introduction: searching old designs, sizing,
drawings, manufacturability, assembly, routing, costing, FMEA and release. Knowledge sits in people and
old files. The Wipro Hydraulics NPI agent proved the flow for one product family; this generalises it.

## Users
Design engineers, manufacturing engineers, cost and quality engineers, engineering managers at OEMs and
tier 1 suppliers across construction, automotive, agriculture, fluid power, material handling, elevators, drones.

## Scope v1
- Industry > product > model > sub assembly > part navigation, 8 products, 3 models each
- Spec editing and customer brief reading (requirements agent) that cascade to every part load
- 10 stage workbench per part with an agent per stage and an engine that validates every output
- Archive with status aware reuse, and released parts written back
- Exports: drawing PDF, SVG, DXF, STL, BOM CSV, routing CSV, FMEA and control plan CSV, full JSON record

## Out of scope v1
Sign in, multi tenant storage (browser storage only), native Creo or SolidWorks files, PDM sync,
client data onboarding UI. These are the phase 2 items, mirroring the Wipro phases.

## Success
An engineer takes a part from brief to released package in under 15 minutes, with every number traceable
to a check, and accepts the draft with light review.
