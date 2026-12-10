---
layout: page
permalink: /writeups/
title: write-ups
nav: true
nav_order: 2
description: Cybersecurity write-ups, grouped by platform and target.
---

<div class="projects writeups-page">
  <p class="writeups-intro">Field notes from Hack The Box, Hackviser and hands-on security labs. Choose English or French on each target card.</p>

{% assign writeup_posts = site.posts | where_exp: "post", "post.writeup_id != nil" %}
{% assign platforms = writeup_posts | group_by_exp: "post", "post.writeup_platform" | sort_natural: "name" %}

  <div class="writeup-filters" data-writeup-filters hidden>
    <div class="writeup-filter">
      <label for="writeup-platform-filter">Platform</label>
      <select id="writeup-platform-filter" data-filter="platform">
        <option value="">All platforms</option>
        {% for platform in platforms %}
          <option value="{{ platform.name | slugify }}">{{ platform.name | escape }}</option>
        {% endfor %}
      </select>
    </div>
    <div class="writeup-filter">
      <label for="writeup-difficulty-filter">Difficulty</label>
      <select id="writeup-difficulty-filter" data-filter="difficulty">
        <option value="">All difficulties</option>
        <option value="easy">Easy</option>
        <option value="medium">Medium</option>
        <option value="hard">Hard</option>
        <option value="insane">Insane</option>
        <option value="unspecified">Not specified</option>
      </select>
    </div>
    <div class="writeup-filter">
      <label for="writeup-os-filter">Operating system</label>
      <select id="writeup-os-filter" data-filter="os">
        <option value="">All systems</option>
        <option value="linux">Linux</option>
        <option value="windows">Windows</option>
        <option value="web">Web</option>
        <option value="other">Other / not specified</option>
      </select>
    </div>
  </div>
  <p class="writeup-results" data-writeup-results role="status" aria-live="polite"></p>
  <p class="writeup-empty" data-writeup-empty hidden>No write-ups match these filters.</p>

{% for platform in platforms %}
{% assign platform_id = platform.name | slugify %}

<div class="writeup-platform-group" data-platform-group="{{ platform_id }}">
  <a id="{{ platform_id }}" href="#{{ platform_id }}">
    <h2 class="category">{{ platform.name }}</h2>
  </a>

{% assign machines = platform.items | group_by_exp: "post", "post.writeup_id" | sort_natural: "name" %}

  <div class="row row-cols-1 row-cols-md-3">
    {% for machine in machines %}
      {% assign machine_post = machine.items | first %}
      {% assign english_posts = machine.items | where: "writeup_language", "en" %}
      {% assign french_posts = machine.items | where: "writeup_language", "fr" %}
      {% assign machine_os = "other" %}
      {% if machine_post.tags contains "linux" %}
        {% assign machine_os = "linux" %}
      {% elsif machine_post.tags contains "windows" %}
        {% assign machine_os = "windows" %}
      {% elsif machine_post.tags contains "web" %}
        {% assign machine_os = "web" %}
      {% endif %}
      <div class="col mb-4">
        <article class="writeup-card" data-platform="{{ machine_post.writeup_platform | slugify }}" data-difficulty="{{ machine_post.writeup_difficulty | default: 'unspecified' | slugify }}" data-os="{{ machine_os }}">
          <div class="writeup-card__image">
            <img src="{{ machine_post.writeup_image | relative_url }}" alt="{{ machine_post.writeup_title | default: machine_post.title | escape }}" width="1600" height="900" loading="lazy" decoding="async">
            <div class="writeup-card__fallback" aria-hidden="true">&gt; TARGET: {{ machine_post.title | escape }}</div>
          </div>
          <div class="writeup-card__body">
            <p class="writeup-card__meta">{% if machine_post.writeup_difficulty %}{{ machine_post.writeup_difficulty }}{% else %}{{ machine_post.writeup_platform }}{% endif %}</p>
            <h3>{{ machine_post.writeup_title | default: machine_post.title | escape }}</h3>
            <p>{{ machine_post.description | escape }}</p>
            <div class="writeup-card__links">
              {% for post in english_posts %}
                <a class="writeup-language-link" href="{{ post.url | relative_url }}" lang="en" aria-label="Read {{ machine_post.writeup_title | default: machine_post.title | escape }} in English">EN</a>
              {% endfor %}
              {% for post in french_posts %}
                <a class="writeup-language-link writeup-language-link--fr" href="{{ post.url | relative_url }}" lang="fr" aria-label="Lire {{ machine_post.writeup_title | default: machine_post.title | escape }} en français">FR</a>
              {% endfor %}
            </div>
          </div>
        </article>
      </div>
    {% endfor %}
  </div>
</div>
{% endfor %}
</div>

<script src="{{ '/assets/js/writeups.js' | relative_url }}" defer></script>
