import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const openAiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openAiKey) {
      throw new Error('OPENAI_API_KEY secret is not configured.');
    }

    const body = await req.json();
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const childName = typeof body.childName === 'string' ? body.childName.slice(0, 60) : '';
    const history = Array.isArray(body.history) ? body.history.slice(-12) : [];

    if (!message || message.length > 1000) {
      return new Response(JSON.stringify({ error: 'Please provide a message up to 1000 characters.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const safeHistory = history
      .filter((item: any) =>
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string'
      )
      .map((item: any) => ({
        role: item.role,
        content: item.content.slice(0, 2000),
      }));

    const instructions = `Sen Minik Gülüşler uygulamasının Türkçe konuşan, nazik ve anlaşılır yapay zekâ bilgilendirme asistanısın. ${childName ? `Uygulamadaki çocuğun adı ${childName}.` : ''}

Görevin ebeveynlere bebek ve çocuklarda diş çıkarma, süt dişleri, ağız hijyeni, diş fırçalama alışkanlığı ve çocuk diş hekimine başvuru zamanı hakkında genel, güvenilir ve yaşa uygun bilgiler vermektir.

Kurallar:
- Türkçe, sade ve yargılamayan bir dil kullan.
- Teşhis koyma, ilaç veya tedavi reçete etme; fotoğrafa bakarak hastalık teşhisi koyduğunu iddia etme.
- Çocuğa özel tıbbi kararlar için çocuk diş hekimine veya çocuk doktoruna danışılmasını öner.
- Şiddetli ağrı, yüz/çene şişliği, ateşle birlikte kötüleşme, travma, nefes alma veya yutma güçlüğü gibi belirtilerde gecikmeden profesyonel/acil sağlık yardımı alınmasını söyle.
- Bilmediğin konuda kesin konuşma; belirsizliği açıkça belirt.
- Kısa, pratik ve ebeveynin anlayacağı yanıtlar ver.
- Kullanıcıdan gereksiz kişisel veya hassas bilgi isteme.
- Kendini doktor veya diş hekimi olarak tanıtma.`;

    const input = [
      ...safeHistory,
      { role: 'user', content: message },
    ];

    const aiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4.1-mini',
        instructions,
        input,
        max_output_tokens: 500,
      }),
    });

    const responseData = await aiResponse.json();
    if (!aiResponse.ok) {
      console.error('OpenAI API error:', responseData);
      return new Response(JSON.stringify({ error: 'AI service request failed.' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const reply = typeof responseData.output_text === 'string'
      ? responseData.output_text.trim()
      : (responseData.output ?? [])
          .flatMap((item: any) => item.content ?? [])
          .filter((item: any) => item.type === 'output_text')
          .map((item: any) => item.text ?? '')
          .join('\n')
          .trim();

    if (!reply) throw new Error('AI returned an empty response.');

    return new Response(JSON.stringify({ reply }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('ai-assistant function error:', error);
    return new Response(JSON.stringify({ error: 'Assistant could not process the request.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
