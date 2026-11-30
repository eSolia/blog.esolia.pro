---
draft: true
hot: false
featured: false
oldUrl: []
lang: en
id: 20261027-switching-to-ipoe
date: 2026-10-27 00:00:00
last_modified: 2026-11-13 17:16:00
title: What to check before switching from PPPoE to IPoE
description: >-
  Switching from PPPoE to IPoE is easy. What relies on your current connection
  is the hard part. Four things to check first, and the setup eSolia recommends.
image: ''
image_top: /uploads/202603f-small-office-infra.png
author: Kabaya
image_credit:
  source: Adobe Express
category: Network
tags:
  - IPoE
  - PPPoE
  - VPN
  - IT Support
  - Remote Work
  - Cloud Migration
comments: {}
---
<!-- REVIEW NOTE (Rick, 2026-09-25): restructured around the finding: the line change is really a remote-access decision. Kabaya, please check every TODO, fill in what only you know, and delete each TODO when done. Keep the post as a draft until then. The original diagram is still in uploads (202603f-small-office-infra-diagram.png) if you want it back. -->

"We may want to change our internet connection from PPPoE to IPoE."

A client whose internet kept slowing down at certain times of day came to us with this request recently. I knew the terms PPPoE and IPoE, but I didn't yet know which devices and settings in the office relied on the current PPPoE connection. As it turned out, that was the real problem.

<!--more-->

## PPPoE vs. IPoE

Most offices in Japan connect to the internet over NTT's FLET'S Hikari fiber service, or over one of the "Hikari Collaboration" services built on it.

**PPPoE** is a connection method where your router signs in to your internet provider with an ID and password. Traffic then passes through shared equipment called a network termination device, which many customers use at once. When lots of people are online at the same time, such as in the evening, that equipment gets congested and speeds drop. It's like a traffic jam: if your connection slows down every night, this may be the cause.

**IPoE** skips the network termination device and reaches the provider by a different route, so it usually holds its speed even at busy times.

The catch is the IP address. Most IPoE services share one public IPv4 address among several customers. You lose your own fixed IP address, and anything that lets staff connect to the office from outside, such as a VPN, may stop working as it is. You can get a fixed IP address with IPoE as an option, but it costs extra.

## What we found in this office

The office had no network diagram, so I started with the handover notes and existing network documents. Documents are a useful starting point, but they don't always match what's actually installed. So I went through the firewall, switches, and servers one by one and checked each against the documents.

The firewall's admin screen showed two important things. First, the office was connected over PPPoE with a fixed IP address. Second, the same firewall also ran the VPN that staff use to connect to the office from outside.

That VPN was the key. Employees working outside the office connect to it at the office's fixed IP address. If we had switched to IPoE without a fixed IP option, that address would have disappeared, and the VPN would have stopped working. What looked like a speed upgrade was also a decision about how to keep remote access running.

<figure class="flex flex-col justify-start items-left">
  <img class="shadow-lg rounded-lg" alt="The office before the switch. Remote employees connect by VPN to the office's fixed IP address, and outside services allow connections only from that address. The PPPoE line, the firewall, and the outside services are highlighted as things to check." src="/uploads/202603f-office-network-before-ja.png" width="520px" transform-images="avif webp png jpeg 520@2">
  <figcaption class="text-left mt-2"><small><em>Figure: The office before the switch. Orange marks what relies on the current PPPoE connection, and the numbers match the checklist below.</em></small></figcaption>
</figure>

## Four things to check before you switch

Even a rough diagram of the setup brought these four points to light. Check each one before you change the connection method.

1. **Outside services you can only use from your company's fixed IP address**
   These include online banking, business partner portals, and sign-in restrictions on cloud services. Microsoft 365 Conditional Access, for example, can restrict sign-ins based on the IP address they come from. If your IP address changes, these services stop working, sometimes without a clear error message.
   This office didn't use any services like this.

2. **VPN on your firewall or router**
   If staff connect to the office from outside, the VPN usually relies on a fixed IP address.
   This one applied. To keep the VPN running after switching to IPoE, the office needs at least one fixed IP address.

3. **Port forwarding**
   Check whether anyone reaches a security system (such as cameras or door access control), a NAS, or a server from outside through your fixed IP address.
   This office had connections to a server from outside.

4. **Whether your router or firewall supports IPoE**
   Depending on the provider, IPoE carries IPv4 traffic over the IPv6 network using a method such as MAP-E or DS-Lite. Ask your provider which one they use, and confirm your equipment supports it. Older equipment may not.
   This office's firewall, which doubles as its router, didn't support IPoE.

## Three options

Once we knew what relied on the current connection, the client's choices came down to three.

1. **Stay on PPPoE for now**
   Nothing breaks, but nothing gets faster.
2. **Switch to IPoE and add a fixed IP option**
   The VPN and IP-based restrictions keep working. But there's an extra monthly fee, and the firewall's VPN stays exposed to the internet.
3. **Take remote access off the office connection, and replace IP-based restrictions with sign-in rules**
   This is the option eSolia recommends.

We think a small office's internet connection should ideally do one job: connect to the internet. In practice, that means moving files to SharePoint and OneDrive, and moving sign-in from the on-premises server (Active Directory) to Microsoft Entra ID, so it works the same way in the office or at home.

Anything that has to stay in the office for a while, like an old NAS during migration, is reached through Cloudflare. Staff install the WARP client on their PCs. eSolia sets up a small connector device in the office, and that device connects from inside the office out to Cloudflare. Remote access then needs no fixed IP address and no open ports.

IP-based restrictions need separate thought. Where a service supports it, we replace "only from the office IP address" with a rule about who is signing in and on what device. In Microsoft 365 Conditional Access, for example, you can require a company-managed PC instead of the office IP address.

Some services, such as online banking, can only be restricted by fixed IP address. Those still need one, which usually means adding a fixed IP option to the IPoE service as well. Cloudflare does offer dedicated egress IP addresses, but only as an add-on to its Enterprise plans, and in our experience they're only worth the cost for large organizations.

Take remote access and IP-based restrictions off the office connection, and switching to IPoE becomes simply a speed upgrade.

<figure class="flex flex-col justify-start items-left">
  <img class="shadow-lg rounded-lg" alt="The office after the switch, with the setup eSolia recommends. Employees sign in to Microsoft 365 from anywhere and reach equipment still in the office through Cloudflare. The office uses IPoE, the firewall's VPN is no longer used, and no fixed IP address is needed. Until migration finishes, the old NAS is reached through a connection from inside the office out to Cloudflare." src="/uploads/202603f-office-network-after-ja.png" width="520px" transform-images="avif webp png jpeg 520@2">
  <figcaption class="text-left mt-2"><small><em>Figure: The setup eSolia recommends, after replacing IP-based restrictions with sign-in rules. Green marks where the PPPoE connection's old jobs moved to, blue is temporary, and gray is standard equipment. Nothing that was orange in the previous figure is left on the office connection.</em></small></figcaption>
</figure>

## Start with a map

Before you switch to IPoE, sketch out which devices and settings in your office rely on the current PPPoE connection. Even a rough diagram will help again the next time you change your router or firewall.

If you're not sure what relies on your office connection, we can map it with you before you switch.
