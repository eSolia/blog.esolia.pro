---
draft: false
hot: false
featured: false
oldUrl: []
lang: en
id: 202603a-copilot-pc-performance
date: 2026-11-30 09:54:00
last_modified: 2026-11-30 09:54:00
title: 'PC running slow? Check whether Copilot starts with Windows'
description: 'A slow PC with no new software: the Copilot app was eating memory and CPU. Stop it launching at startup, and keep using Copilot in Word and Outlook.'
image: /uploads/202603a-copilot-pc-performance-en.png
image_top: /uploads/202603a-copilot-pc-performance.png
author: K.Y.
image_credit:
  source: Adobe Express
category: Windows
tags:
  - Copilot
  - PC Performance
comments: {}
---
More and more people are using MS Copilot as a standard AI assistant tool for Windows PCs. However, Copilot itself can sometimes slow down PC performance. Based on actual cases reported to our IT help desk, we'll share some examples. Please check your company PC as well.

<!--more-->

## Copilot app is running in the background
We got an email from a user saying that the PC gradually became sluggish during operation even though there have been no newly installed applications or major updates. When we checked the user’s PC when the issue occurred, multiple applications were running, but we found that the Copilot app was significantly consuming memory and CPU resources.

## Turn OFF Copilot to prevent it from launching when starting your PC
To completely close an app, the simple method is to terminate it via Task Manager. However, depending on your environment, Copilot may be on the background app list rather than on the running app list. If so, locating & closing Copilot among numerous background apps is annoying.

<figure class="flex flex-col justify-start items-left">
  <img alt="Screenshot of ending the Copilot app from Task Manager" src="/uploads/202603a-copilot-pc-performance-en1.png" width="600px" transform-images="avif webp png jpeg 600@2">
</figure>

To prevent Copilot from launching automatically, follow these steps:  Remove it from startup apps.

Restart your PC to apply changes and refresh the system.

Go to Settings app > Apps > Startup, find Copilot, and if it's turned on, switch it off > Restart your PC

<figure class="flex flex-col justify-start items-left">
  <img alt="Screenshot of disabling Copilot from Startup apps" src="/uploads/202603a-copilot-pc-performance-en2end.png" width="700px" transform-images="avif webp png jpeg 700@2">
</figure>

## Summary
This method only prevents the standalone Copilot application from launching.

<figure class="flex flex-col justify-start items-left">
  <img alt="Screenshot of the home page of Copilot" src="/uploads/202603a-copilot-pc-performance-en3.png" width="500px" transform-images="avif webp png jpeg 500@2">
</figure>

Copilot within individual applications like Outlook or Word (Copilot add-in) will not be affected by this disabling. You can continue using Copilot within each respective application.

If you're experiencing performance issues, especially on your company PC, it’s worth checking if Copilot is launching automatically and affecting the PC performance.

If "my PC is slow" tickets are taking over your day, eSolia's [bilingual IT helpdesk in Tokyo](https://esolia.co.jp/en/services/outsourcing/helpdesk/) can take them on, in Japanese and English.
