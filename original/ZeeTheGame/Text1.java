import greenfoot.*;
public class Text1 extends Actor {
    public Text1 (String text) {
        GreenfootImage text1 = new GreenfootImage(text.length()*20, 30);
        text1.setColor(Color.YELLOW);
        text1.setFont(text1.getFont().deriveFont(30f));
        text1.drawString(text, 2, 20);
        setImage(text1);
    }
    
    public void setText1(String text) {
        GreenfootImage text1 = getImage();
        text1.clear();
        text1.drawString(text, 2, 20);
    }
}
