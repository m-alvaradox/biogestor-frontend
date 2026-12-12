import { classifyExternalReference } from './external-reference';

describe('classifyExternalReference', () => {
  it.each([
    'https://drive.google.com/file/d/example',
    'https://dropbox.com/s/example',
    'https://example.org:8443/data',
    'https://127.0.0.1/data',
    'https://[2001:0db8::1]/data',
    'https://example.org/%20data',
    's3://bucket/prefix/',
    's3://bucket/object.json',
  ])('accepts %s', (reference) => {
    expect(classifyExternalReference(reference)).not.toBe('invalid');
  });

  it.each([
    'https:///example.org',
    'https://@example.org/x',
    'https://user:password@example.org/x',
    'https://example.org:0/x',
    'https://example.org:65536/x',
    'https://example.org\\data',
    'https://example.org/data path',
    'https://999.999.999.999/data',
    'https://127.000.0.1/x',
    'https://%65xample.org/x',
    'http://example.org/data',
    'javascript:alert(1)',
    'data:text/plain,test',
    'file:///tmp/data',
    's3://bucket',
    's3://bucket/key?token=value',
  ])('rejects %s', (reference) => {
    expect(classifyExternalReference(reference)).toBe('invalid');
  });

  it('rejects references longer than 2048 characters', () => {
    expect(classifyExternalReference(`https://example.org/${'a'.repeat(2048)}`)).toBe('invalid');
  });
});
